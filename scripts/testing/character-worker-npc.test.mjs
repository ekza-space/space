import assert from "node:assert/strict";
import { test } from "node:test";
import { ComputePool } from "../characters/compute.mjs";
import { createWorker } from "../characters/worker.mjs";
import { nvidiaLoad } from "../characters/nvidia-load.mjs";

const node = { nodeId: "node-1", name: "Kitten", model: "gemma3:4b" };
const task = { nodeId: node.nodeId, system: "Speak briefly.", prompt: "Where is the forest?" };
const answer = {
  response: JSON.stringify({ reply: "Through the portal.", action: "help", target: 1 }),
  prompt_eval_count: 81,
  eval_count: 14,
};
const sketch = {
  nodeId: node.nodeId,
  jobId: "sketch",
  character: { name: "Orbit", personality: "Witty", style: "Warm" },
  brief: "A reading room",
  available: ["cloud-sofa", "banana-palm", "lamp"],
};
const poll = (pool, extra = {}) => pool.handle("/worker/poll", { ...node, npcSlots: 3, ...extra });
const submit = (pool, job, result = answer) =>
  pool.handle("/worker/result", { nodeId: node.nodeId, jobId: job.jobId, lease: job.lease, result });

test("worker permissions are explicit, bounded and stable through pickup", async () => {
  const pool = new ComputePool();
  await pool.handle("/worker/poll", node);
  assert.deepEqual(pool.npcNodes(), []);
  await assert.rejects(pool.inferNpc(task), { status: 503 });
  for (const npcSlots of [4, -1, 1.5, "2", null]) {
    await assert.rejects(poll(pool, { npcSlots }), { status: 400 });
  }
  await poll(pool, { npcOnly: true });
  assert.deepEqual(pool.nodes(), []);
  await assert.rejects(pool.infer(sketch), { status: 503 });
  for (const extra of [{ prompt: " " }, { system: "x".repeat(4097) }, { prompt: "x".repeat(8193) }]) {
    await assert.rejects(pool.inferNpc({ ...task, ...extra }), { status: 400 });
  }
  const done = pool.inferNpc({ ...task, format: {}, visitor: "private", jobId: "caller-id" });
  await assert.rejects(pool.handle("/worker/poll", node), { status: 409 });
  await assert.rejects(poll(pool, { npcOnly: true, npcSlots: 1 }), { status: 409 });
  const { job } = await poll(pool, { npcOnly: true });
  assert.deepEqual(Object.keys(job).sort(), ["jobId", "kind", "lease", "prompt", "system"]);
  assert.notEqual(job.jobId, "caller-id");
  assert.equal(job.kind, "npc");
  assert.equal(job.prompt, task.prompt);
  assert.equal(job.system, task.system);
  await submit(pool, job, { ...answer, other: "strip" });
  assert.deepEqual(await done, answer);
  await assert.rejects(submit(pool, job), { status: 409 });
});

test("three assigned residents share a single execution slot with room designs", async () => {
  const pool = new ComputePool();
  await poll(pool);
  const a = pool.inferNpc(task);
  assert.equal(pool.nodes()[0].busy, true);
  assert.equal(pool.npcNodes()[0].busy, true);
  await assert.rejects(pool.inferNpc(task), { status: 409 });
  await assert.rejects(pool.infer(sketch), { status: 409 });
  await submit(pool, (await poll(pool)).job);
  await a;
  const b = pool.infer(sketch);
  assert.equal(pool.npcNodes()[0].busy, true);
  await assert.rejects(pool.inferNpc(task), { status: 409 });
  await submit(pool, (await poll(pool)).job, {
    say: "A new room",
    props: sketch.available,
    inputTokens: 80,
    outputTokens: 22,
  });
  await b;
  assert.equal(pool.npcNodes()[0].busy, false);
});

test("disconnect, lost heartbeat and absolute NPC deadline reject pending and late results", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const pool = new ComputePool();
  await poll(pool);
  t.mock.timers.tick(6_001);
  assert.deepEqual(pool.npcNodes(), []);
  await poll(pool);
  const first = assert.rejects(pool.inferNpc(task), { status: 504 });
  t.mock.timers.tick(5_000);
  const { job } = await poll(pool);
  t.mock.timers.tick(20_999);
  assert.equal(pool.npcNodes()[0].busy, true);
  t.mock.timers.tick(1);
  await first;
  assert.deepEqual(pool.npcNodes(), []);
  await poll(pool);
  const next = assert.rejects(pool.inferNpc(task), { status: 504 });
  const second = (await poll(pool)).job;
  await assert.rejects(submit(pool, job), { status: 409 });
  pool.disconnect(node.nodeId);
  await next;
  await assert.rejects(submit(pool, second), { status: 409 });
});

test("bad operator envelopes cannot settle or leave the machine available until it polls again", async () => {
  const pool = new ComputePool();
  for (const patch of [
    { response: {} },
    { response: "[" },
    { response: "null" },
    { response: "[]" },
    { response: JSON.stringify({ reply: "ы".repeat(2048) }) },
    { prompt_eval_count: 8193 },
    { prompt_eval_count: 0 },
    { eval_count: 1.2 },
    { eval_count: 0 },
    { eval_count: 321 },
  ]) {
    await poll(pool);
    const done = assert.rejects(pool.inferNpc(task), { status: 422 });
    const { job } = await poll(pool);
    await assert.rejects(submit(pool, job, { ...answer, ...patch }), { status: 422 });
    await done;
    assert.equal(pool.npcNodes().length, 0);
  }
});

const env = {
  EKZA_NODE_KEY: "test-key",
  EKZA_NODE_NAME: node.name,
  EKZA_NPC_SLOTS: "2",
  EKZA_NPC_ONLY: "1",
  EKZA_OLLAMA_PORT: "12450",
};
const tag = { name: node.model, size: 12345, digest: "c".repeat(64) };

test("operator-owned generation grammar, verified local endpoint, VRAM and periodic health check", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const pool = new ComputePool();
  let tagData = tag;
  let loaded = [];
  let generation;
  const worker = createWorker(env, async (url, opts) => {
    assert.equal(opts.redirect, "error");
    if (url.port === "7195") {
      assert.equal(opts.headers.Authorization, "Bearer test-key");
      const data = await pool.handle(url.pathname, { ...JSON.parse(opts.body), nodeId: node.nodeId });
      if (data.job)
        Object.assign(data.job, {
          url: "https://invalid.example",
          model: "m",
          format: {},
          think: true,
          options: { num_ctx: 64000 },
        });
      return Response.json(data);
    }
    assert.equal(url.origin, "http://127.0.0.1:12450");
    assert.equal(opts.headers?.Authorization, undefined);
    if (url.pathname === "/api/tags") return Response.json({ models: [tagData] });
    if (url.pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
    if (url.pathname === "/api/ps") return Response.json({ models: loaded });
    assert.equal(url.pathname, "/api/generate");
    generation = JSON.parse(opts.body);
    loaded = [{ model: node.model, size_vram: 1000, digest: tag.digest }];
    return Response.json({ done: true, model: node.model, ...answer });
  });
  await worker();
  assert.deepEqual(pool.nodes(), []);
  assert.deepEqual(pool.npcNodes(), [
    { id: node.nodeId, name: node.name, model: node.model, slots: 2, busy: false, vramBytes: null },
  ]);
  const pending = pool.inferNpc(task);
  await worker();
  assert.deepEqual(await pending, answer);
  assert.equal(generation.think, false);
  assert.equal(generation.model, node.model);
  assert.equal(generation.prompt, task.prompt);
  assert.equal(generation.system, task.system);
  assert.deepEqual(generation.options, { num_ctx: 8192, num_predict: 320, temperature: 0.5 });
  assert.deepEqual(Object.keys(generation.format.properties), ["reply", "action", "target"]);
  assert.deepEqual(generation.format.properties.target.enum, [1]);
  assert.equal(generation.format.properties.reply.maxLength, 320);
  await worker();
  assert.equal(pool.npcNodes()[0].vramBytes, 1000);
  loaded[0].digest = "a".repeat(64);
  t.mock.timers.tick(5000);
  await worker();
  assert.equal(pool.npcNodes()[0].vramBytes, null);
  tagData = { ...tag, remote_host: "remote" };
  t.mock.timers.tick(5000);
  await assert.rejects(worker(), /installed local model/);
  t.mock.timers.tick(1001);
  assert.deepEqual(pool.npcNodes(), []);
});

test("disabled workers refuse incompatible jobs even from a modified gateway", async () => {
  for (const patch of [
    { EKZA_NPC_SLOTS: "0" },
    { EKZA_NPC_SLOTS: "4" },
    { EKZA_NPC_ONLY: "yes" },
    { EKZA_OLLAMA_PORT: "0" },
    { EKZA_OLLAMA_PORT: "65536" },
    { EKZA_OLLAMA_PORT: "https://invalid.example" },
  ]) {
    assert.throws(() => createWorker({ ...env, ...patch }));
  }
  for (const [settings, job] of [
    [{ EKZA_NODE_KEY: "test" }, { ...task, kind: "npc", jobId: "x" }],
    [env, sketch],
  ]) {
    let calls = 0,
      failure;
    const worker = createWorker(settings, async (url, opts) => {
      if (url.pathname === "/api/tags") return Response.json({ models: [tag] });
      if (url.pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
      if (url.pathname === "/api/ps") return Response.json({}, { status: 404 });
      if (url.pathname === "/worker/poll") return Response.json({ job: { ...job, lease: "test" } });
      if (url.pathname === "/api/generate") calls++;
      if (url.pathname === "/worker/result") failure = JSON.parse(opts.body);
      return Response.json({});
    });
    await assert.rejects(worker(), /Local inference failed/);
    assert.deepEqual(failure, { jobId: job.jobId, lease: "test", error: "inference_failed" });
    assert.equal(calls, 0);
  }
});

test("failed delivery checks release the slot without issuing a job or revealing a prompt", async () => {
  const pool = new ComputePool();
  await poll(pool);
  for (const valid of [
    () => false,
    () => {
      throw new Error("private state");
    },
  ]) {
    const pending = assert.rejects(pool.inferNpc({ ...task, valid }), { status: 409, code: "npc-cancelled" });
    assert.equal(pool.npcNodes()[0].busy, true);
    assert.deepEqual(await poll(pool), { job: null });
    await pending;
    assert.equal(pool.npcNodes()[0].busy, false);
  }
  const done = pool.inferNpc({ ...task, valid: () => true });
  const { job } = await poll(pool);
  assert.equal("valid" in job, false);
  await submit(pool, job);
  assert.deepEqual(await done, answer);
});

test("optional NVIDIA reporting queries one card with fixed arguments and keeps unsupported readings unknown", async (t) => {
  const hardware = { ...env, EKZA_OLLAMA_PORT: "11434", EKZA_NPC_GPU_INDEX: "0" };
  for (const index of ["", "-1", "16", "1,2", "1.5", "00", " 1", "1;2", true, null]) {
    assert.throws(() => createWorker({ ...hardware, EKZA_NPC_GPU_INDEX: index }), /GPU index/);
  }
  assert.throws(() => createWorker({ ...env, EKZA_NPC_GPU_INDEX: "0" }), /default local/);
  assert.throws(() => createWorker({ EKZA_NODE_KEY: "test", EKZA_NPC_GPU_INDEX: "0" }), /NPC slots/);
  const run = t.mock.fn(async () => ({ stdout: " 100\r\n" }));
  assert.equal(await nvidiaLoad(15, run, { platform: "linux" }), 100);
  const [file, args, options] = run.mock.calls[0].arguments;
  assert.equal(file, "nvidia-smi");
  assert.deepEqual(args, ["--id=15", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"]);
  assert.ok(options.timeout > 0 && options.timeout <= 1000);
  assert.equal(options.shell, undefined);
  assert.deepEqual(Object.keys(options.env), ["PATH", "SystemRoot"]);
  for (const stdout of ["", "N/A", "-1", "101", "0%", "7.2", "12\n7", "0,100", null]) {
    assert.equal(await nvidiaLoad(0, async () => ({ stdout })), undefined);
  }
  assert.equal(
    await nvidiaLoad(0, async () => {
      throw new Error("NVIDIA unreachable");
    }),
    undefined
  );
});

test("opted-in utilization updates during generation and an old heartbeat cannot claim the next job", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1000 });
  const pool = new ComputePool();
  const values = ["0", "87", "N/A"];
  const run = t.mock.fn(async () => ({ stdout: values.shift() }));
  let heartbeat;
  const received = Promise.withResolvers();
  const response = Promise.withResolvers();
  const request = async (url, opts) => {
    if (url.pathname === "/api/tags") return Response.json({ models: [tag] });
    if (url.pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
    if (url.pathname === "/api/ps") return Response.json({ models: [] });
    if (url.pathname === "/api/generate") {
      received.resolve();
      return Response.json(await response.promise);
    }
    const body = { ...JSON.parse(opts.body), nodeId: node.nodeId };
    if (url.pathname === "/worker/poll" && body.lease) heartbeat = body;
    return Response.json(await pool.handle(url.pathname, body));
  };
  const worker = createWorker({ ...env, EKZA_NPC_GPU_INDEX: "0", EKZA_OLLAMA_PORT: "11434" }, request, run);
  await worker();
  assert.equal(pool.npcNodes()[0].gpuPercent, 0);
  const pending = pool.inferNpc(task);
  const result = worker();
  await received.promise;
  assert.equal(run.mock.callCount(), 1);
  t.mock.timers.tick(5000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(pool.npcNodes()[0].busy, true);
  assert.equal(pool.npcNodes()[0].gpuPercent, 87);
  assert.equal(run.mock.callCount(), 2);
  assert.ok(heartbeat?.lease);
  assert.equal("gpuIndex" in heartbeat, false);
  response.resolve({ ...answer, done: true, model: node.model });
  await result;
  await pending;
  const second = pool.inferNpc(task);
  assert.deepEqual(await pool.handle("/worker/poll", heartbeat), { job: null });
  await worker();
  await second;
  t.mock.timers.tick(5000);
  await worker();
  assert.equal(run.mock.callCount(), 3);
  assert.equal("gpuPercent" in pool.npcNodes()[0], false);
});

test("the pool ignores invalid measurements, built-in workers and tunnel proxies", async () => {
  for (const gpuPercent of [-1, 1.1, 101, "5", null, undefined]) {
    const pool = new ComputePool();
    await poll(pool, { gpuPercent });
    assert.equal("gpuPercent" in pool.npcNodes()[0], false);
  }
  for (const nodeId of ["local-operator", "host-12345"]) {
    const pool = new ComputePool();
    await poll(pool, { nodeId, gpuPercent: 98 });
    assert.equal("gpuPercent" in pool.npcNodes()[0], false);
  }
});
