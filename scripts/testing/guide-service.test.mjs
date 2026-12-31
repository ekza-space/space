import { test } from "node:test";
import assert from "node:assert/strict";
import { gpu, relay } from "../characters/guide-worker.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const sql = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { operator, gateway } = sql ? await import("../characters/guide-service.mjs") : {};
const model = "approved:4b";
const digest = "f".repeat(64);
const input = { prompt: "Hello", system: "Greet" };
const success = { model, response: "{}", done: true, prompt_eval_count: 7, eval_count: 8 };

test("only one worker and one active Kitten request, no delayed delivery", { skip: !sql }, async () => {
  const pool = operator(model);
  const poll = () => pool.worker({ action: "poll" });
  const result = (id) => pool.worker({ action: "result", id, result: success });
  const controller = new AbortController();
  const run = () => pool.generate(input, controller.signal);
  assert.throws(run);
  const ready = poll();
  assert.throws(poll);
  const turn = run();
  assert.throws(run);
  assert.throws(poll);
  const { job } = await ready;
  assert.equal(job.prompt, input.prompt);
  assert.equal(result("old").accepted, false);
  assert.ok(result(job.id).accepted);
  assert.equal(await turn, success);
  assert.equal(result(job.id).accepted, false);
  const next = poll();
  const late = run();
  controller.abort();
  await assert.rejects(late);
  assert.equal(result((await next).job.id).accepted, false);
  const idle = poll();
  pool.stop();
  assert.deepEqual(await idle, { job: null });
});

test(
  "ticket ceilings leave access to deletion and history, worker distinct from browsers",
  { skip: !sql },
  () => {
    let now = 0;
    const call = gateway({ handle: (_owner, path) => path }, { worker: () => "worker" }, () => now);
    const owner = "a".repeat(64);
    assert.equal(call("/guide/worker", "worker", {}), "worker");
    assert.throws(() => call("/guide/worker", owner, {}), { status: 403 });
    assert.throws(() => call("/guide/history", "worker", {}), { status: 403 });
    for (let i = 0; i < 8; i++) call("/guide/ticket", owner, {});
    assert.throws(() => call("/guide/ticket", owner, {}), { status: 429 });
    assert.equal(call("/guide/history", owner, {}), "/guide/history");
    assert.equal(call("/guide/forget", owner, {}), "/guide/forget");
    now += 60001;
    call("/guide/ticket", owner, {});
  }
);

test("operator pins model and local generation settings, rejects non-GPU and changed model", async () => {
  let vram = 1024,
    generation;
  const request = async (url, init) => {
    assert.equal(url.origin, "http://127.0.0.1:11572");
    assert.equal(init.redirect, "error");
    if (url.pathname === "/api/tags") return Response.json({ models: [{ name: model, size: 10, digest }] });
    if (url.pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
    if (url.pathname === "/api/ps") return Response.json({ models: [{ model, size_vram: vram, digest }] });
    assert.equal(url.pathname, "/api/generate");
    generation = JSON.parse(init.body);
    return Response.json({ ...success, private: "ignored" });
  };
  const host = gpu({ model, digest, request, port: 11572 });
  await host.warm();
  assert.equal(generation.prompt, "");
  const job = { ...input, model, tools: ["anything"], format: "json", options: { num_predict: 9999 } };
  const reply = await host.run(job);
  assert.deepEqual(reply, { result: success, vram });
  assert.equal(generation.tools, undefined);
  assert.equal(generation.format.properties.reply.maxLength, 240);
  assert.equal(generation.options.num_predict, 192);
  assert.equal(generation.think, false);
  await assert.rejects(host.run({ ...job, model: "untrusted" }));
  await assert.rejects(gpu({ model, digest: "c".repeat(64), request, port: 11572 }).run(job));
  vram = 0;
  await assert.rejects(host.run(job));
});

test("relay only sends the operator key to its fixed HTTPS address without redirects", async () => {
  const send = relay(digest, async (url, init) => {
    assert.equal(url, "https://wss.ekza.io/api/characters/guide/worker");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer " + digest);
    assert.deepEqual(JSON.parse(init.body), { action: "poll" });
    return Response.json({ job: null });
  });
  assert.deepEqual(await send({ action: "poll" }), { job: null });
});
