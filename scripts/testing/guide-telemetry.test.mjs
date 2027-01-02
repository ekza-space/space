import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { serve } from "../characters/guide-worker.mjs";

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "ekza-guide-telemetry-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  t.mock.timers.enable({ apis: ["setInterval"] });
  return { directory };
}

test("GPU samples continue during inference, omit the device and never turn outages into idle readings", async (t) => {
  const options = fixture(t);
  const controller = new AbortController();
  const running = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const readings = [0, undefined, -1, 100, 103, 1.5, 65];
  const indices = [];
  const sent = [];
  const run = serve(
    {
      async warm() {},
      run() {
        running.resolve();
        return finish.promise;
      },
    },
    async (msg) => {
      sent.push(msg);
      if (msg.action === "gpuLoad" && msg.gpuPercent === 100) throw Error("offline");
      if (msg.action === "poll") return { job: { id: "local-job" } };
      if (msg.action === "result") controller.abort();
      return { accepted: true };
    },
    {
      ...options,
      signal: controller.signal,
      index: "2",
      read(index) {
        indices.push(index);
        return readings.shift();
      },
    }
  );
  await running.promise;
  await setImmediate();
  for (let i = 1; i < 7; i++) {
    t.mock.timers.tick(5000);
    await setImmediate();
  }
  finish.resolve({ result: { ok: true } });
  await run;
  t.mock.timers.tick(5000);
  await setImmediate();
  assert.deepEqual(indices, Array(7).fill(2));
  assert.deepEqual(
    sent.filter((m) => m.action === "gpuLoad"),
    [
      { action: "gpuLoad", gpuPercent: 0 },
      { action: "gpuLoad", gpuPercent: 100 },
      { action: "gpuLoad", gpuPercent: 65 },
    ]
  );
  assert.equal(sent.at(-1).action, "result");
});

test("telemetry is opt-in and a pending sample neither overlaps nor outlives the GPU slot", async (t) => {
  const options = fixture(t);
  const pending = Promise.withResolvers();
  let reads = 0;
  const sent = [];
  for (const index of [undefined, 16, 0]) {
    const controller = new AbortController();
    await serve(
      { async warm() {} },
      async (msg) => {
        sent.push(msg);
        t.mock.timers.tick(20000);
        controller.abort();
        return {};
      },
      {
        ...options,
        signal: controller.signal,
        index,
        read() {
          reads++;
          return pending.promise;
        },
      }
    );
  }
  pending.resolve(29);
  await setImmediate();
  assert.equal(reads, 1);
  assert.deepEqual(sent, Array(3).fill({ action: "poll" }));
});
