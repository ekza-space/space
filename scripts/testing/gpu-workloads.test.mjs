import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { MODEL, BUILD } from "../teachers/model.mjs";
import { manage } from "../gpu/manager.mjs";
import { control, reserve } from "../gpu/capacity.mjs";
import { gpu } from "../characters/guide-device.mjs";
import { executeOffer, runAgent } from "../characters/compute-agent.mjs";
import { profile } from "../characters/compute-client.mjs";

const unix = { skip: process.platform === "win32", timeout: 20000 };
const run = promisify(execFile);

// Real application adapters in different processes. All model responses
// and private messages are synthetic. No network except loopback.
const worker = `
import { MODEL } from "../teachers/model.mjs";
import { privateGpu } from "../gpu/local.mjs";
import { createLocalModel } from "../characters/local-model.mjs";
import { provider } from "../teachers/inference.mjs";
const [kind, port, count] = process.argv.slice(1);
const signal = AbortSignal.timeout(12000);
const messages = [{role:"user", content:kind==="owner" ? "local-only-sentinel" : kind}];
const teacher = provider({provider:"ollama", model:MODEL, baseURL:"http://127.0.0.1:"+port, pinned:true});
const studio = createLocalModel(MODEL, fetch, Number(port));
const kepos = privateGpu({port:Number(port), guest:kind==="guest"});
for (let i=0; i<Number(count); i++) {
  if(kind==="education") await teacher(messages, false, signal);
  else if(kind==="studio") await studio.generate({prompt:messages[0].content}, signal);
  else await kepos.generate(messages, {signal,onText:()=>{}});
}
`;

async function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "eg-"));
  const old = { HOME: process.env.HOME, EKZA_GPU_SHARED: process.env.EKZA_GPU_SHARED };
  process.env.HOME = home;
  process.env.EKZA_GPU_SHARED = "1";
  const stop = new AbortController();
  const ready = Promise.withResolvers();
  const manager = manage({
    allow: ["guest", "education", "studio", "guide"],
    signal: stop.signal,
    ready: ready.resolve,
  });
  await Promise.race([manager, ready.promise]);
  const stats = { active: 0, peak: 0, calls: 0 };
  const calls = [];
  const ollama = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const tag = { name: MODEL, digest: BUILD, size: 42, size_vram: 42 };
    if (req.url === "/api/tags" || req.url === "/api/ps") return res.end(JSON.stringify({ models: [tag] }));
    if (req.url === "/api/show") return res.end(JSON.stringify({ capabilities: ["completion"] }));
    const request = JSON.parse(body);
    calls.push(request.messages?.[0]?.content ?? request.prompt);
    stats.calls++;
    stats.peak = Math.max(stats.peak, ++stats.active);
    await sleep(stats.calls <= 3 ? 100 : 6);
    stats.active--;
    const response = JSON.stringify({ reply: "Hello", action: "help", target: 1 });
    res.end(
      JSON.stringify({
        model: MODEL,
        message: { content: "ok" },
        response,
        eval_count: 2,
        prompt_eval_count: 2,
        done: true,
        done_reason: "stop",
      }) + "\n"
    );
  });
  ollama.listen(0, "127.0.0.1");
  await once(ollama, "listening");
  t.after(async () => {
    stop.abort();
    await manager;
    ollama.close();
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(home, { force: true, recursive: true });
  });
  const port = ollama.address().port;
  const launch = (kind, count = 1) =>
    run(process.execPath, ["--input-type=module", "-e", worker, kind, String(port), String(count)], {
      cwd: new URL(".", import.meta.url),
      timeout: 14000,
    });
  return { stats, port, launch, stop, manager, calls };
}

test("50 model calls share one slot across Kepos, Education and Studio processes", unix, async (t) => {
  const { launch, stats, stop, manager } = await fixture(t);
  await Promise.all([launch("owner", 16), launch("education", 17), launch("studio", 17)]);
  assert.deepEqual(stats, { active: 0, peak: 1, calls: 50 });
  const state = await control("status");
  assert.deepEqual(
    Object.values(state.totals).map((row) => row.runs),
    [16, 0, 0, 17, 17]
  );
  assert.ok(!JSON.stringify(state).includes("local-only-sentinel"));
  await control("disable guest");
  await assert.rejects(launch("guest"));
  await launch("owner");
  assert.equal(stats.calls, 51);
  stop.abort();
  await manager;
  await assert.rejects(launch("owner"));
  assert.equal(stats.calls, 51);
});

test(
  "Guide refuses busy or revoked offers before accept and releases before retrying delivery",
  unix,
  async (t) => {
    const { port, stats } = await fixture(t);
    const device = gpu({ model: MODEL, digest: BUILD, port });
    const offer = { attempt_id: randomUUID(), profile, fence: 1, remaining_ms: 5000, accept_within_ms: 800 };
    const session = { session_id: randomUUID(), epoch: 1 };
    const signal = AbortSignal.timeout(8000);
    const events = [];
    let lost = true,
      duringDelivery;
    const send = async (path, body) => {
      if (path.endsWith("/accept")) {
        events.push("accept");
        return { profile, remaining_ms: 4500, input: { system: "Greet", prompt: "Hello" } };
      }
      events.push(body.reason ?? body.outcome);
      if (body.outcome === "generated" && lost) {
        lost = false;
        duringDelivery = (await control("status")).active;
        throw Error("missing ack");
      }
    };
    const execute = () =>
      executeOffer({ offer, session, signal, device, send, model: MODEL, uncertain: assert.fail });
    const done = await reserve("owner", signal);
    try {
      assert.equal(await execute(), "failed");
    } finally {
      await done(false, false);
    }
    await control("disable guide");
    assert.equal(await execute(), "failed");
    assert.equal(stats.calls, 0);
    await control("enable guide");
    assert.equal(await execute(), "generated");
    assert.deepEqual(events, ["busy", "busy", "accept", "generated", "generated"]);
    assert.equal(stats.calls, 1);
    assert.equal(duringDelivery, null);
    assert.equal((await control("status")).totals.guide.runs, 1);
  }
);

test("Guide, Education and private Kepos share capacity without sharing prompts", unix, async (t) => {
  const { port, launch, stats, calls } = await fixture(t);
  const signal = AbortSignal.timeout(12000);
  const packets = [];
  const commands = [];
  // Observe actual requests to the local manager, excluding loopback HTTP
  // where the model is supposed to receive each synthetic prompt.
  const observe = ({ socket }) => {
    if (!socket.remoteAddress) socket.on("data", (chunk) => commands.push(String(chunk)));
  };
  subscribe("net.server.socket", observe);
  t.after(() => unsubscribe("net.server.socket", observe));
  const pending = [];
  async function enqueue(kind) {
    const child = launch(kind);
    pending.push(child);
    async function waitForQueue() {
      while ((await control("status")).waiting < pending.length) await sleep(10, undefined, { signal });
    }
    await Promise.race([waitForQueue(), child.then(() => assert.fail("ran before Guide released"))]);
  }
  const send = async (path, body) => {
    packets.push({ path, body });
    if (path.endsWith("/accept")) {
      // Hold the real Guide reservation until the lower priority caller is
      // queued first, then the owner. Never depend on process startup order.
      await enqueue("education");
      await enqueue("owner");
      return { profile, remaining_ms: 12000, input: { system: "Greet", prompt: "guide" } };
    }
  };
  const outcome = await executeOffer({
    offer: { attempt_id: randomUUID(), profile, fence: 1, remaining_ms: 14000, accept_within_ms: 800 },
    session: { session_id: randomUUID(), epoch: 1 },
    device: gpu({ model: MODEL, digest: BUILD, port }),
    model: MODEL,
    signal,
    uncertain: assert.fail,
    send,
  });
  const logs = await Promise.all(pending);
  assert.equal(outcome, "generated");
  assert.deepEqual(calls, ["guide", "local-only-sentinel", "education"]);
  assert.equal(stats.peak, 1);
  assert.equal(packets.length, 2);
  assert.equal(packets[1].body.outcome, "generated");
  const wire = commands.join("");
  assert.match(wire, /try guide\n/);
  assert.match(wire, /wait education\n/);
  assert.match(wire, /wait owner\n/);
  assert.doesNotMatch(
    JSON.stringify({ wire, packets, logs, status: await control("status") }),
    /local-only-sentinel/
  );
});

test("managed Guide drains before a replacement registers and warms", unix, async (t) => {
  const { port, stats } = await fixture(t);
  const config = {
    device: gpu({ model: MODEL, digest: BUILD, port }),
    manifest: "a".repeat(64),
    signal: AbortSignal.timeout(8000),
    model: MODEL,
  };
  const boots = new Set();
  const beats = [];
  const send = async (path, body) => {
    if (path === "sessions") {
      boots.add(body.boot_id);
      await assert.rejects(runAgent({ ...config, send: assert.fail }), { code: "EEXIST" });
      return { session_id: randomUUID(), epoch: boots.size, heartbeat_ms: 5000, stale_ms: 15000 };
    }
    assert.ok(path.endsWith("/heartbeat"));
    beats.push([body.epoch, body.seq, body.status]);
    return { command: "drain" };
  };
  await runAgent({ ...config, send });
  await runAgent({ ...config, send });
  assert.equal(boots.size, 2);
  assert.deepEqual(beats, [[1, 1, "ready"], [2, 1, "ready"]]);
  assert.deepEqual(stats, { active: 0, peak: 1, calls: 2 });
  assert.equal((await control("status")).totals.guide.runs, 2);
});
