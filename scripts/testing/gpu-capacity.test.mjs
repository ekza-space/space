import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createConnection } from "node:net";
import { once } from "node:events";
import { manage } from "../gpu/manager.mjs";
import { reserve, control, localSocket } from "../gpu/capacity.mjs";

const unix = { skip: process.platform === "win32", timeout: 9000 };
async function setup(t, allow = ["studio", "education", "guest", "guide"]) {
  const directory = mkdtempSync(join(tmpdir(), "eg-"));
  const stop = new AbortController();
  const ready = Promise.withResolvers();
  const server = manage({ directory, signal: stop.signal, ready: ready.resolve, allow });
  await Promise.race([ready.promise, server]);
  t.after(async () => {
    stop.abort();
    await server;
    rmSync(directory, { force: true, recursive: true });
  });
  const take = (name, signal, immediate) => reserve(name, signal, { directory, immediate });
  const status = (action = "status") => control(action, directory);
  return { directory, take, status, stop, server };
}
async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (await predicate()) return;
    await sleep(5);
  }
  assert.fail("state transition timed out");
}
test("one GPU across 50 reservations, with the owner next and no preemption", unix, async (t) => {
  const { take, status, directory } = await setup(t);
  await assert.rejects(manage({ directory }), { code: "EEXIST" });
  const release = await take("studio");
  await assert.rejects(take("guide", undefined, true), { code: "EBUSY" });
  let active = 0,
    peak = 0;
  const order = [];
  const jobs = Array.from({ length: 49 }, async (_, i) => {
    const lane = i === 48 ? "owner" : i % 2 ? "education" : "guest";
    const done = await take(lane);
    peak = Math.max(peak, ++active);
    order.push(lane);
    await sleep(2);
    active--;
    await done();
    await done();
  });
  await until(async () => (await status()).waiting === 49);
  assert.deepEqual(order, []);
  await release();
  await Promise.all(jobs);
  assert.equal(peak, 1);
  assert.equal(order[0], "owner");
  const state = await status();
  assert.equal(state.active, null);
  assert.equal(
    Object.values(state.totals).reduce((sum, row) => sum + row.runs, 0),
    50
  );
});
test("pause rejects volunteers, keeps owner access, and does not expand grants", unix, async (t) => {
  const { take, status } = await setup(t, ["education"]);
  const release = await take("education");
  const waiting = assert.rejects(take("education"), { code: "EBUSY" });
  await until(async () => (await status()).waiting === 1);
  assert.equal((await status("pause")).active, "education");
  await waiting;
  await release();
  await assert.rejects(take("education"), { code: "EBUSY" });
  await (
    await take("owner")
  )();
  await status("resume");
  await status("disable education");
  await assert.rejects(take("education"), { code: "EBUSY" });
  await (
    await take("owner")
  )();
  await assert.rejects(status("enable guest"));
  await status("enable education");
  await assert.rejects(take("guest"), { code: "EBUSY" });
  await (
    await take("education")
  )();
});
test(
  "a cancelled waiter does not strand a reservation and shutdown drains the active job",
  unix,
  async (t) => {
    const { take, status, server, stop, directory } = await setup(t);
    const release = await take("studio");
    const caller = new AbortController();
    const waiting = assert.rejects(take("owner", caller.signal), { name: "AbortError" });
    await until(async () => (await status()).waiting === 1);
    caller.abort();
    await waiting;
    await until(async () => (await status()).waiting === 0);
    stop.abort();
    assert.ok(existsSync(join(directory, "slot-0.lock")));
    await release();
    await server;
    assert.ok(!existsSync(join(directory, "slot-0.lock")));
    await assert.rejects(take("owner"));
  }
);
test("a lost running client quarantines the slot even across a manager restart", unix, async (t) => {
  const { directory, take, status, server, stop } = await setup(t);
  const socket = createConnection(localSocket(directory));
  socket.write("wait education\n");
  assert.equal(String((await once(socket, "data"))[0]), "ready\n");
  socket.write("begin\n");
  assert.equal(String((await once(socket, "data"))[0]), "go\n");
  socket.destroy();
  await until(async () => (await status()).blocked);
  await assert.rejects(take("owner"), { code: "EBUSY" });
  stop.abort();
  await server;
  await assert.rejects(manage({ directory }), { code: "EEXIST" });
});

test("a late release cannot free or quarantine the successor's slot", unix, async (t) => {
  const { take, status } = await setup(t);
  const previous = await take("guide");
  await previous();
  const current = await take("owner");
  try {
    await previous(true);
    await assert.rejects(take("education", undefined, true), { code: "EBUSY" });
    const state = await status();
    assert.equal(state.blocked, false);
    assert.equal(state.active, "owner");
    assert.equal(state.totals.guide.runs, 1);
  } finally {
    await current();
  }
  assert.equal((await status()).totals.owner.runs, 1);
});
