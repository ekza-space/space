import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { ComputePool } from "../characters/compute.mjs";
import { createWorker, readPairingKey } from "../characters/worker.mjs";

const node = { nodeId: "n1", name: "Studio", model: "gemma3:4b" };
const installed = { name: node.model, size: 12345, digest: "a".repeat(64) };
const completion = { capabilities: ["completion"] };
const task = {
  nodeId: node.nodeId, jobId: "opaque/id",
  character: { name: "Orbit", personality: "Witty", style: "Warm", owner: "private" },
  brief: "A reading room", available: ["cloud-sofa", "banana-palm", "lamp", "rug"],
  privateHistory: "not for operators",
};
const result = { say: "A cosy corner.", props: task.available.slice(0, 3), inputTokens: 110, outputTokens: 24 };
const poll = pool => pool.handle("/worker/poll", node);
const submit = (pool, job, output = result) => pool.handle("/worker/result", {
  nodeId: node.nodeId, jobId: job.jobId, lease: job.lease, result: output,
});

test("operator uses only its local Ollama and sends gateway credentials only to the gateway", async () => {
  const pool = new ComputePool();
  const calls = [];
  const worker = createWorker({ EKZA_NODE_KEY: "test-key", EKZA_NODE_NAME: node.name }, async (url, options) => {
    calls.push(url.pathname);
    assert.equal(options.redirect, "error");
    if (url.pathname === "/api/tags") {
      assert.equal(url.origin, "http://127.0.0.1:11434");
      assert.equal(options.headers?.Authorization, undefined);
      return Response.json({ models: [installed] });
    }
    const body = JSON.parse(options.body);
    assert.ok(!options.body.includes("test-key"));
    if (url.port === "7195") {
      assert.equal(options.headers.Authorization, "Bearer test-key");
      const data = await pool.handle(url.pathname, { ...body, nodeId: node.nodeId });
      if (data.job) {
        assert.deepEqual(Object.keys(data.job).sort(), ["available", "brief", "character", "jobId", "lease"]);
        assert.equal(data.job.character.owner, undefined);
        data.job.url = "https://invalid.example";
        data.job.model = "not-allowed";
      }
      return Response.json(data);
    }
    assert.equal(url.origin, "http://127.0.0.1:11434");
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(body.model, node.model);
    if (url.pathname === "/api/show") return Response.json(completion);
    assert.equal(body.stream, false);
    assert.deepEqual(body.format.properties.props.items.enum, task.available);
    assert.equal(body.format.properties.props.minItems, 3);
    assert.equal(JSON.parse(body.prompt).brief, task.brief);
    assert.ok(!body.prompt.includes("private"));
    return Response.json({
      model: node.model, done: true, prompt_eval_count: 110, eval_count: 24,
      response: JSON.stringify({ ...result, inputTokens: 7000, outputTokens: 500, extra: "ignore" }),
    });
  });
  await worker();
  assert.deepEqual(pool.nodes(), [{ id: node.nodeId, name: node.name, model: node.model, busy: false }]);
  const pending = pool.infer(task);
  await worker();
  assert.deepEqual(await pending, result);
  assert.deepEqual(calls, [
    "/api/tags", "/api/show", "/worker/poll", "/worker/poll",
    "/api/tags", "/api/show", "/api/generate", "/worker/result",
  ]);
});

test("the job is delivered once, bound to an operator, and cannot be replayed against a later attempt", async () => {
  const pool = new ComputePool();
  await assert.rejects(pool.infer(task), { status: 503 });
  await poll(pool);
  const first = pool.infer(task);
  assert.equal(pool.nodes()[0].busy, true);
  await assert.rejects(pool.infer(task), { status: 409 });
  const { job } = await poll(pool);
  assert.deepEqual(await poll(pool), { job: null });
  await assert.rejects(pool.handle("/worker/result", { ...job, nodeId: "other", result }), { status: 409 });
  await assert.rejects(submit(pool, { ...job, jobId: "other" }), { status: 409 });
  await submit(pool, job);
  assert.deepEqual(await first, result);
  const second = pool.infer(task);
  const { job: next } = await poll(pool);
  await assert.rejects(submit(pool, job), { status: 409 });
  await submit(pool, next);
  assert.deepEqual(await second, result);
  assert.equal(pool.nodes()[0].busy, false);
});

test("invalid outputs and fabricated usage cannot settle jobs, even from a leased operator", async () => {
  const pool = new ComputePool();
  await poll(pool);
  for (const invalid of [
    { say: " " }, { say: "x".repeat(241) }, { props: ["lamp", "lamp", "rug"] },
    { props: ["unknown", "lamp", "rug"] }, { props: [...task.available, "rug"] }, { props: [...task.available, "rug", "rug"] },
    { outputTokens: 513 }, { inputTokens: 8193 }, { inputTokens: null }, { outputTokens: 1.5 },
  ]) {
    const rejection = assert.rejects(pool.infer(task), { status: 422 });
    const { job } = await poll(pool);
    await assert.rejects(submit(pool, job, { ...result, ...invalid }), { status: 422 });
    await rejection;
    assert.equal(pool.nodes()[0].busy, false);
  }
});

test("idle operators expire and a late result cannot revive an expired lease", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000 });
  const pool = new ComputePool();
  await poll(pool);
  t.mock.timers.tick(6_001);
  assert.deepEqual(pool.nodes(), []);
  await poll(pool);
  const missed = assert.rejects(pool.infer(task), { status: 504 });
  t.mock.timers.tick(6_001);
  await missed;
  assert.deepEqual(pool.nodes(), []);
  await poll(pool);
  const failed = assert.rejects(pool.infer(task), { status: 504 });
  const { job } = await poll(pool);
  t.mock.timers.tick(55_001);
  await failed;
  await assert.rejects(submit(pool, job), { status: 409 });
  assert.deepEqual(pool.nodes(), []);
});

test("a failed local generation only reports a generic failure and unblocks the caller", async () => {
  const pool = new ComputePool();
  const worker = createWorker({ EKZA_NODE_KEY: "test-key" }, async (url, options) => {
    if (url.pathname === "/api/show") return Response.json(completion);
    if (url.pathname === "/api/tags") return Response.json({ models: [installed] });
    if (url.pathname === "/api/generate") throw new Error("local model details");
    const body = JSON.parse(options.body);
    if (url.pathname === "/worker/result") {
      assert.equal(body.error, "inference_failed");
      assert.ok(!options.body.includes("local model details"));
    }
    return Response.json(await pool.handle(url.pathname, { ...body, nodeId: node.nodeId }));
  });
  await worker();
  const failed = assert.rejects(pool.infer(task), { status: 502 });
  await assert.rejects(worker(), /Local inference failed/);
  await failed;
});

test("the operator refuses insecure remote gateways and missing credentials", () => {
  assert.throws(() => createWorker({ EKZA_URL: "http://example.org", EKZA_NODE_KEY: "test" }), /HTTPS/);
  assert.throws(() => createWorker({}), /operator key/);
  assert.throws(() => createWorker({ EKZA_NODE_KEY: "test", EKZA_MODEL: "gemma3:cloud" }), /model/);
});

test("every leased job rechecks the local model before forwarding player text", async () => {
  for (const [tags, show] of [
    [{ remote_host: "remote" }], [{ details: { remote_model: "hosted" } }],
    [{ model: "model:cloud" }], [{ size: 0 }], [{ digest: "b".repeat(64) }],
    [{}, { remote_model: "remote" }], [{}, { details: { remote_host: "remote" } }],
    [{}, { cloud: true }], [{}, { capabilities: ["embedding"] }],
  ]) {
    const pool = new ComputePool();
    let changed = false;
    let generated = false;
    const worker = createWorker({ EKZA_NODE_KEY: "test" }, async (url, options) => {
      if (url.pathname === "/api/tags") {
        return Response.json({ models: [{ ...installed, ...changed && tags }] });
      }
      if (url.pathname === "/api/show") return Response.json({ ...completion, ...changed && show });
      if (url.pathname === "/api/generate") {
        generated = true;
        throw new Error("Untrusted model");
      }
      return Response.json(await pool.handle(url.pathname, { ...JSON.parse(options.body), nodeId: node.nodeId }));
    });
    await worker();
    changed = true;
    const failure = assert.rejects(pool.infer(task), { status: 502 });
    await assert.rejects(worker(), /Local inference failed/);
    await failure;
    assert.equal(generated, false);
  }
});

test("pairing requires a TTY, hides pasted text and restores terminal mode on success and cancellation", async () => {
  await assert.rejects(readPairingKey({ isTTY: false }), /terminal/);
  const input = new PassThrough();
  input.isTTY = true;
  input.setRawMode = mode => { input.isRaw = mode; };
  let transcript = "";
  const output = { isTTY: true, write: chunk => { transcript += chunk; } };
  const secret = "db".repeat(32);
  const key = readPairingKey(input, output);
  assert.equal(input.isRaw, true);
  input.write(secret + "\r");
  assert.equal(await key, secret);
  assert.equal(input.isRaw, false);
  const cancelled = assert.rejects(readPairingKey(input, output), { name: "AbortError" });
  input.write(secret.slice(0, 40) + "\u0003");
  await cancelled;
  assert.equal(input.isRaw, false);
  assert.ok(!transcript.includes(secret.slice(0, 5)));
});

test("revoking a worker immediately releases the pending reservation and removes it from the list", async () => {
  const pool = new ComputePool();
  await poll(pool);
  const pending = pool.infer(task);
  const { job } = await poll(pool);
  pool.disconnect(node.nodeId);
  assert.deepEqual(pool.nodes(), []);
  await assert.rejects(pending);
  await assert.rejects(submit(pool, job));
});
