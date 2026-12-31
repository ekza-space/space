import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "../characters/guide-worker.mjs";
import { runAgent } from "../characters/compute-agent.mjs";
import { withSlot } from "../gpu/slot.mjs";

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "ekza-guide-slot-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const directory = join(home, ".ekza", "compute");
  // Exercise the default path in a separate process with an isolated home.
  const contender = (entry) => {
    const source = `
      import assert from "node:assert/strict";
      import { serve } from "../characters/guide-worker.mjs";
      import { runAgent } from "../characters/compute-agent.mjs";
      const unexpected = () => process.exit(2);
      const device = { warm: unexpected, run: unexpected };
      const start = () => ${entry};
      await assert.rejects(start(), { code: "EEXIST" });
    `;
    execFileSync(process.execPath, ["--input-type=module", "--eval", source], {
      cwd: new URL(".", import.meta.url),
      env: { ...process.env, HOME: home, USERPROFILE: home },
      timeout: 5000,
    });
  };
  return { directory, contender };
}

test("a draining Guide blocks Compute registration through delivery, then releases the slot", async (t) => {
  const { directory, contender } = fixture(t);
  const stop = new AbortController();
  const running = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const sent = [];
  let blocked = false;
  const guide = serve(
    {
      async warm() {},
      run() {
        running.resolve();
        return finish.promise;
      },
    },
    async (msg) => {
      sent.push(msg.action);
      if (msg.action === "poll") return { job: { id: "local" } };
      contender(
        'runAgent({ device, send: unexpected, manifest: "a".repeat(64), signal: new AbortController().signal })'
      );
      blocked = true;
      return { accepted: true };
    },
    { directory, signal: stop.signal }
  );
  await running.promise;
  stop.abort();
  await assert.rejects(withSlot(directory, assert.fail), { code: "EEXIST" });
  finish.resolve({ result: {} });
  await guide;
  assert.deepEqual(sent, ["poll", "result"]);
  assert.equal(blocked, true);
  await withSlot(directory, () => {});
});

test("Compute prevents a legacy process from warming or polling", async (t) => {
  const { directory, contender } = fixture(t);
  let checked = false;
  const agent = runAgent({
    directory,
    device: { warm: assert.fail },
    signal: new AbortController().signal,
    manifest: "a".repeat(64),
    async send() {
      contender("serve(device, unexpected)");
      checked = true;
      throw new Error("offline fixture");
    },
  });
  await assert.rejects(agent, /offline fixture/);
  assert.equal(checked, true);
  await withSlot(directory, () => {});
});

test("uncertain completion while draining leaves the reservation for inspection", async (t) => {
  const { directory } = fixture(t);
  const stop = new AbortController();
  await serve(
    {
      async warm() {},
      async run() {
        stop.abort();
        throw new Error("backend disconnected");
      },
    },
    async (msg) => (msg.action === "poll" ? { job: { id: "local" } } : { accepted: false }),
    { directory, signal: stop.signal }
  );
  await assert.rejects(withSlot(directory, assert.fail), { code: "EEXIST" });
});
