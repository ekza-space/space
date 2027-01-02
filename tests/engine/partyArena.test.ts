import assert from "node:assert/strict";
import { test } from "node:test";
import { ArenaSession, PendingSeats } from "../../src/features/game-portals/arena";
import type { ArenaLink, Lobby } from "../../src/features/multiplayer/link";

const code = "ABCDEFGHJK23";
const invite = "east." + code;
const join = { type: "arena:open", mode: "join", invite, name: "Alice" };
const seat = { name: "Alice", ready: false, online: true, swap: false };

function fixture() {
  const calls: string[] = [];
  const room: Lobby = {
    code, private: true, rev: 1, phase: "lobby", result: null, seats: [seat, null, null, null],
  };
  let notify: () => void;
  const link = {
    status: "menu" as ArenaLink<unknown>["status"], error: "", invite, room, slot: 0,
    resume: "host-secret",
    open(mode: string) { calls.push(mode); this.status = "connecting"; notify(); },
    close() { calls.push("close"); this.status = "menu"; },
    control(kind: string) { calls.push(kind); },
    input() { calls.push("input"); },
  };
  const arena = new ArenaSession("local", options => {
    notify = options.notify;
    return link;
  });
  const pending = new PendingSeats();
  const controller = new AbortController();
  const start = () => pending.prepare(arena, "Alice", controller.signal);
  const update = (status: typeof link.status) => { link.status = status; notify(); };
  const sent: object[] = [];
  const frame = {
    offered: "", leaves: 0,
    send(msg: object) { sent.push(msg); },
    invite(value: string) { frame.offered = value; },
    leave() { frame.leaves++; },
  };
  return { pending, arena, controller, start, update, room, calls, frame, sent };
}

test("Nightshift hands the reserved seat to the exact route once and replays its latest revision on iframe retry", async () => {
  const f = fixture();
  const prepared = f.start();
  f.update("connecting");
  assert.equal(f.pending.take(invite), undefined);
  f.update("online");
  assert.equal(await prepared, invite);
  f.controller.abort(); // Friends may unmount while the verified game downloads.
  assert.equal(f.pending.take("west." + code), undefined);
  assert.equal(f.pending.take(invite), f.arena);
  assert.equal(f.pending.take(invite), undefined);
  f.room.rev++;
  f.update("online");
  const port = f.arena.attach(f.frame);
  assert.equal(f.sent.length, 0);
  port.receive(join);
  assert.deepEqual(f.sent, [{ type: "arena:status", status: "online", error: "", slot: 0, invite, room: f.room }]);
  assert.equal(f.frame.offered, invite);
  port.close();
  const retry = f.arena.attach(f.frame);
  retry.receive(join);
  assert.deepEqual(f.calls, ["private"]);
  assert.equal(f.sent.length, 2);
  assert.ok(!JSON.stringify(f.sent).includes("host-secret"));
  f.arena.close();
  assert.deepEqual(f.calls, ["private", "close"]);
});

test("cancelled, rejected and abandoned reservations release their seats", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const aborted = fixture();
  const run = aborted.start();
  aborted.controller.abort();
  await assert.rejects(run, { name: "AbortError" });
  assert.deepEqual(aborted.calls, ["private", "close"]);
  for (const status of ["online", "failed"] as const) {
    const bad = fixture();
    bad.room.private = false;
    const rejected = bad.start();
    bad.update(status);
    await assert.rejects(rejected);
    assert.deepEqual(bad.calls, ["private", "close"]);
  }
  const orphan = fixture();
  const waiting = orphan.start();
  orphan.update("online");
  await waiting;
  t.mock.timers.tick(90_001);
  assert.deepEqual(orphan.calls, ["private", "close"]);
  assert.equal(orphan.pending.take(invite), undefined);
});

test("a guest joins normally and only an open online private lobby can invite more players", () => {
  const f = fixture();
  const port = f.arena.attach(f.frame);
  port.receive(join);
  assert.deepEqual(f.calls, ["join"]);
  f.update("online");
  assert.equal(f.frame.offered, invite);
  f.update("reconnecting");
  assert.equal(f.frame.offered, "");
  f.room.seats.fill(seat);
  f.update("online");
  assert.equal(f.frame.offered, "");
  assert.equal(f.frame.leaves, 0);
  f.room.phase = "match";
  f.update("online");
  assert.equal(f.frame.leaves, 1);
  port.receive({ type: "arena:close" });
  assert.equal(f.frame.leaves, 1);
  const quick = fixture();
  quick.room.private = false;
  quick.arena.attach(quick.frame).receive({ ...join, mode: "quick" });
  quick.update("online");
  assert.equal(quick.frame.offered, "");
});

test("stale ports cannot control a replacement frame or release its private lobby", () => {
  const f = fixture();
  const first = f.arena.attach({ ...f.frame });
  first.receive(join);
  f.update("online");
  const next = f.arena.attach(f.frame);
  next.receive(join);
  first.receive({ type: "arena:close" });
  first.close();
  assert.deepEqual(f.calls, ["join"]);
  next.receive({ type: "arena:close" });
  assert.equal(f.frame.leaves, 1);
  assert.deepEqual(f.calls, ["join", "close"]);
});
