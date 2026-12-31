import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { MODEL } from "../teachers/model.mjs";
import { cloudGuide, guideManifest, handleGuideInput } from "../gpu/cloud/guide.mjs";
import { runpodQueue } from "../gpu/cloud/runpod.mjs";
import { simulateRunpod } from "./compute-pair/runpod.mjs";

const job = { model: MODEL, system: "Demo", prompt: "Story", secret: "omit" };
const choice = { reply: "Hello", target: 1, action: "help" };
const result = {
  model: MODEL,
  done: true,
  prompt_eval_count: 10,
  eval_count: 12,
  response: JSON.stringify(choice),
};
const allowed = { workload: "synthetic-kitten", maxAttempts: 1 };
const controller = () => new AbortController();
const queue = (request) => runpodQueue({ endpoint: "kitten-test", key: "test-only", request });

test("loopback Runpod uses one fixed Guide slot, pinned schema and a strict attempt cap", async (t) => {
  const { provider, calls } = await simulateRunpod(t, {
    async run(input) {
      assert.deepEqual(input, { model: MODEL, system: "Demo", prompt: "Story" });
      return { result: { ...result, private: "strip" } };
    },
  });
  const device = cloudGuide({ ...allowed, provider });
  await device.warm();
  const task = device.run(job, controller().signal);
  assert.equal(device.available(), false);
  await assert.rejects(device.run(job, controller().signal));
  assert.deepEqual(await task, { result });
  await assert.rejects(device.run(job, controller().signal));
  assert.deepEqual(device.usage(), { submitted: 1, completed: 1, remaining: 0 });
  assert.equal(calls.filter((s) => s === "run").length, 1);
  assert.ok(calls.includes("status"));
});

test("abort cancels a known provider job and never refunds uncertain capacity", async (t) => {
  const stop = controller();
  const { calls, provider } = await simulateRunpod(t, { run: (_, signal) => sleep(4000, {}, { signal }) });
  const device = cloudGuide({ ...allowed, provider });
  const task = device.run(job, stop.signal);
  for (let i = 0; i < 100 && !calls.includes("status"); i++) await sleep(10);
  stop.abort();
  await assert.rejects(task, /Runpod/);
  assert.equal(calls.at(-1), "cancel");
  assert.deepEqual(device.usage(), { submitted: 1, completed: 0, remaining: 0 });
});

test("no default provider, workload, budget or implicit model changes", async () => {
  const provider = queue(() => assert.fail("no submission"));
  for (const workload of ["personal", "guide", "donation", undefined])
    assert.throws(() => cloudGuide({ ...allowed, provider, workload }));
  for (const maxAttempts of [0, -1, 1.2, 11, undefined])
    assert.throws(() => cloudGuide({ ...allowed, provider, maxAttempts }));
  assert.throws(() => runpodQueue({ endpoint: "kitten-test", key: "test-only" }));
  assert.throws(() => runpodQueue({ endpoint: "../other", key: "test-only", request: fetch }));
  const device = cloudGuide({ ...allowed, provider });
  await assert.rejects(device.run(job, AbortSignal.abort()));
  for (const change of [{ model: "other" }, { system: "" }, { prompt: "x".repeat(16001) }])
    await assert.rejects(device.run({ ...job, ...change }, controller().signal));
  await assert.rejects(
    handleGuideInput({ profile: "guide.gemma4.v1", manifest: "other" }, null, controller().signal)
  );
  assert.equal(device.usage().submitted, 0);
});

test("invalid outputs, late responses and manifest changes never become Guide replies", async () => {
  for (const output of [
    { manifest: "other", result },
    { manifest: guideManifest, result: { ...result, model: "other" } },
    { manifest: guideManifest, result: { ...result, eval_count: 193 } },
    { manifest: guideManifest, result: { ...result, done: false } },
  ]) {
    const device = cloudGuide({ ...allowed, provider: { generate: async () => output } });
    await assert.rejects(device.run(job, controller().signal));
    assert.equal(device.usage().completed, 0);
  }
  const stop = controller();
  const device = cloudGuide({
    ...allowed,
    provider: {
      generate: async () => {
        stop.abort();
        return { manifest: guideManifest, result };
      },
    },
  });
  await assert.rejects(device.run(job, stop.signal));
});

test("an ambiguous submission, 429, malformed packet or changed result ID cannot trigger a second POST", async () => {
  for (const sample of ["lost", "oversize", "rate", "bad", "id", "failed", "unknown"]) {
    const ops = [];
    const provider = queue(async (url) => {
      const op = new URL(url).pathname.split("/")[3];
      ops.push(op);
      if (op === "cancel") return Response.json({});
      if (sample === "lost") throw Error("sensitive provider text");
      if (sample === "rate") return new Response("sensitive", { status: 429 });
      if (sample === "oversize") return new Response("x".repeat(16385));
      if (sample === "bad") return Response.json({ status: "IN_QUEUE", id: "../other" });
      if (sample === "failed") return Response.json({ status: "FAILED", id: "good" });
      if (sample === "unknown") return Response.json({ status: "new", id: "good" });
      return Response.json(
        op === "run" ? { status: "IN_QUEUE", id: "good" } : { status: "COMPLETED", id: "other" }
      );
    });
    const device = cloudGuide({ ...allowed, provider });
    await assert.rejects(device.run(job, controller().signal), (e) => e.message === "Runpod job unavailable");
    assert.equal(ops.filter((op) => op === "run").length, 1);
    assert.equal(ops.includes("cancel"), ["id", "unknown"].includes(sample));
    assert.equal(device.usage().remaining, 0);
  }
});
