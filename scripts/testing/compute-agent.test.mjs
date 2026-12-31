import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { executeOffer, runAgent, withSlot, probeGuide } from "../characters/compute-agent.mjs";
import { computeClient, profile } from "../characters/compute-client.mjs";

const session = { epoch: 1, session_id: randomUUID(), heartbeat_ms: 5000, stale_ms: 15000 };
const offer = { attempt_id: randomUUID(), profile, fence: 1, remaining_ms: 14500, accept_within_ms: 800 };
const task = {
  profile,
  input: { prompt: "Hello", system: "Greet", model: "untrusted", tools: ["bad"] },
  remaining_ms: 14000,
};
const choice = { reply: "Hello!", action: "help", target: 1 };
const model = "approved:26b";
const controller = new AbortController();
const signal = controller.signal;
const manifest = "a".repeat(64);
const result = { response: JSON.stringify(choice), prompt_eval_count: 7, eval_count: 8 };

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "ekza-agent-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("single local reservation and fail closed after uncertain backend completion", async (t) => {
  const directory = temp(t);
  await withSlot(directory, async () => {
    await assert.rejects(
      withSlot(directory, () => assert.fail()),
      { code: "EEXIST" }
    );
  });
  await withSlot(directory, (uncertain) => uncertain());
  await assert.rejects(
    withSlot(directory, () => assert.fail()),
    { code: "EEXIST" }
  );
});

test("lost finish acknowledgment repeats the packet without regenerating or forwarding options", async () => {
  let runs = 0;
  const packets = [];
  const send = async (path, body) => {
    if (path.endsWith("/accept")) return task;
    packets.push(body);
    if (packets.length === 1) throw new Error("lost ACK");
  };
  const device = {
    async run(job) {
      assert.deepEqual(job, { system: "Greet", prompt: "Hello", model });
      runs++;
      return { result };
    },
  };
  const options = { offer, session, send, device, model, signal, uncertain: assert.fail };
  await assert.rejects(executeOffer({ ...options, offer: { ...offer, profile: "other" } }));
  assert.equal(await executeOffer(options), "generated");
  assert.equal(runs, 1);
  assert.deepEqual(packets[0], packets[1]);
  assert.deepEqual(packets[0].model_result, choice);
});

test("pause before warm-up and independent heartbeat state", async (t) => {
  const directory = temp(t);
  const local = new AbortController();
  const calls = [];
  const send = async (path, body) => {
    calls.push(path.split("/").at(-1));
    if (path === "sessions") return session;
    if (path.endsWith("/heartbeat")) {
      assert.equal(body.status, "ready");
      return { command: "drain" };
    }
    throw new Error("Unexpected offer");
  };
  const config = {
    send,
    model,
    directory,
    manifest,
    signal: local.signal,
    device: {
      async warm() {
        calls.push("warm");
      },
    },
  };
  const paused = runAgent({ ...config, paused: () => true });
  local.abort();
  await assert.rejects(paused);
  assert.deepEqual(calls, ["sessions"]);
  await runAgent({ ...config, signal });
  assert.deepEqual(calls, ["sessions", "sessions", "warm", "heartbeat"]);
});

test("unknown device state after interrupted generation blocks the next assignment", async () => {
  let blocked = false;
  const device = {
    async run() {
      throw new Error("disconnected");
    },
  };
  const send = async (path, body) => {
    if (path.endsWith("/accept")) return task;
    assert.equal(body.reason, "device_error");
  };
  const outcome = await executeOffer({
    offer,
    session,
    send,
    device,
    model,
    signal,
    uncertain: () => {
      blocked = true;
    },
  });
  assert.equal(outcome, "failed");
  assert.equal(blocked, true);
});

test("pilot client sends credentials only to pinned loopback without redirects", async () => {
  assert.throws(() => computeClient({ port: "42@elsewhere", key: manifest }));
  const request = async (url, init) => {
    assert.equal(url, "http://127.0.0.1:7654/v1/sessions");
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    return new Response(null, { status: 403 });
  };
  await assert.rejects(computeClient({ port: 7654, key: manifest, request })("sessions", {}), {
    status: 403,
  });
});

test("owner becomes busy during poll, no prompt is requested and no GPU call starts", async () => {
  const packets = [];
  const device = { available: async () => false, run: assert.fail };
  const send = async (path, body) => packets.push([path, body.reason]);
  assert.equal(
    await executeOffer({ offer, session, send, device, model, signal, uncertain: assert.fail }),
    "failed"
  );
  assert.deepEqual(packets, [["attempts/" + offer.attempt_id + "/finish", "busy"]]);
});

test("local manifest binds the approved model tag and weight digest", async () => {
  const { manifestDigest } = await import("../characters/guide-device.mjs");
  const original = manifestDigest(model, manifest);
  assert.match(original, /^[a-f0-9]{64}$/);
  assert.notEqual(original, manifestDigest(model, "b".repeat(64)));
  assert.notEqual(original, manifestDigest("another:26b", manifest));
});

test("the live warm-up probe specifies all three Guide fields for structured generation", async () => {
  const device = {
    async run(job, received) {
      assert.equal(received, signal);
      assert.equal(job.model, model);
      assert.equal(job.prompt, "Hello");
      const sample = JSON.parse(job.system.match(/{.*}/)[0]);
      assert.equal(sample.target, 1);
      assert.equal(sample.action, "help");
      assert.ok(sample.reply.trim());
      return { result };
    },
  };
  assert.deepEqual(await probeGuide(device, model, signal), { result });
});
