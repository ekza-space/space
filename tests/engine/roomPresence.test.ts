import { strict as assert } from "node:assert";
import { EventEmitter } from "node:events";
import { it, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { bindRoomPresence, type RoomStatus } from "../../src/features/realtime/roomPresence";
import { createRoster } from "../../src/features/realtime/roster";
import { REALTIME_EVENTS as events, type RealtimeSocket } from "../../src/realtime/protocol";
import type { RemoteClients } from "../../src/world/types";

function fixture(t: TestContext, timeoutMs = 10_000, roomId = "17") {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible", hasFocus: () => false });
  const cleanup: (() => void)[] = [];
  for (const key of ["document", "window"]) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value: page, configurable: true });
    cleanup.push(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const socket = Object.assign(new EventEmitter(), { connected: true, id: "me" });
  const statuses: RoomStatus[] = [];
  const renders: RemoteClients[] = [];
  const arrivals: RemoteClients[] = [];
  const claims: number[] = [];
  const leaves: number[] = [];
  socket.on(events.joinSpace, (value) => claims.push(value.claimId));
  socket.on(events.leaveSpace, (value) => leaves.push(value.claimId));
  let claim = 0;
  const binding = bindRoomPresence({
    roomId, socket: socket as unknown as RealtimeSocket, timeoutMs, presenceToken: "guest",
    clients: (value) => renders.push(value),
    status: (value, initial) => {
      statuses.push(value);
      if (initial) arrivals.push(initial);
    },
    error: () => {}, nextClaim: () => ++claim,
  });
  t.after(() => { binding.dispose(); cleanup.forEach((restore) => restore()); });
  const ready = (claimId: number) => {
    socket.emit(events.existingClients, { me: {}, peer: { nickname: "visitor" } });
    socket.emit(events.presenceReady, { roomId, claimId });
  };
  return { binding, socket, page, statuses, claims, leaves, renders, arrivals, ready };
}

it("reserves landing spots using only earlier arrivals even when a new visitor joins in the same frame", t => {
  const f = fixture(t);
  f.ready(1);
  f.socket.emit(events.newUser, { id: "next", userData: { nickname: "friend" } });
  assert.deepEqual(f.arrivals.map(peers => Object.keys(peers)), [["peer"]]);
  assert.deepEqual(Object.keys(f.renders[f.renders.length - 1]), ["peer", "next"]);
});

it("requires a matching snapshot and claim, ignores stale replies and cleans up subscriptions", (t) => {
  const f = fixture(t);
  f.ready(0);
  f.socket.emit(events.presenceReady, { roomId: "17", claimId: 1 });
  f.socket.emit(events.roomError, { roomId: "17", claimId: 0, code: "storage_failed" });
  assert.deepEqual(f.statuses, ["joining"]);
  f.ready(1);
  assert.deepEqual(Object.keys(f.renders[f.renders.length - 1]), ["peer"]);
  assert.deepEqual(f.statuses, ["joining", "online"]);
  f.binding.dispose();
  f.page.dispatchEvent(new Event("focus"));
  assert.deepEqual(f.leaves, [2]);
  assert.equal(f.socket.listenerCount(events.move), 0);
  assert.deepEqual(f.claims, [1]);
});

it("releases a hung join, supports retry and rejects an unreadable room", async (t) => {
  const f = fixture(t, 15);
  await delay(35);
  assert.deepEqual(f.leaves, [2]);
  f.binding.retry();
  f.ready(1);
  f.socket.emit(events.roomError, { roomId: "17", claimId: 3, code: "storage_failed" });
  f.binding.retry();
  f.ready(4);
  assert.deepEqual(f.statuses, ["joining", "failed", "joining", "failed", "joining", "online"]);
});

it("drops stale poses on disconnect and allows a superseded tab to reclaim on focus", (t) => {
  const f = fixture(t);
  f.ready(1);
  f.socket.emit("disconnect");
  f.socket.emit("connect");
  f.ready(2);
  f.socket.emit(events.presenceSuperseded, { roomId: "17" });
  f.page.dispatchEvent(new Event("focus"));
  f.page.dispatchEvent(new Event("focus"));
  f.ready(3);
  assert.deepEqual(f.claims, [1, 2, 3]);
  assert.deepEqual(f.statuses, ["joining", "online", "offline", "joining", "online", "superseded", "joining", "online"]);
});

it("keeps one pose buffer across 1000 movements and only renders appearance changes", () => {
  const roster = createRoster({ peer: { nickname: "guest" } }, "me");
  const packet = { id: "peer", position: [1, 2, 3] as [number, number, number], rotation: 0, serverSeq: 1 };
  const first = roster.move(packet)!;
  const buffer = first.peer.motion!;
  for (let i = 2; i <= 1001; i++) {
    assert.equal(roster.move({ ...packet, serverSeq: i, position: [i, 2, 3], rotation: i }), undefined);
  }
  roster.move(packet);
  roster.move({ ...packet, serverSeq: 1002, position: [NaN, 0, 0] });
  assert.deepEqual(buffer, { position: [1001, 2, 3], rotation: 1001 });
  const next = roster.move({ ...packet, serverSeq: 1002, avatar: "owl" })!;
  assert.equal(next.peer.motion, buffer);
  assert.equal(next.peer.nickname, "guest");
  assert.equal(first.peer.avatar, undefined);
  assert.equal(roster.move({ ...packet, id: "me" }), undefined);
  assert.deepEqual(roster.remove("peer"), {});
  assert.ok(roster.move(packet));
});

it("combines compact motion with profile swaps and legacy packets without rolling back a pose", () => {
  const roster = createRoster({});
  const first = roster.join({ id: "peer", userData: {
    position: [0, 1, 2], avatar: "tall", avatarHeightScale: 1.4, nickname: "Lou",
  } })!;
  assert.equal(roster.move({ id: "peer", serverSeq: 3, rotation: 1, position: [2, 3, 4] }), undefined);
  assert.equal(first.peer.avatarHeightScale, 1.4);
  const changed = roster.join({ id: "peer", userData: { position: [0, 0, 0], avatar: "regular" } })!;
  assert.equal(changed.peer.avatarHeightScale, undefined);
  assert.equal(changed.peer.nickname, "Lou");
  assert.deepEqual(changed.peer.motion, { position: [2, 3, 4], rotation: 1 });
  assert.equal(roster.move({ id: "peer", serverSeq: 4, rotation: 2, position: [5, 6, 7] }), undefined);
  const legacy = roster.move({ id: "peer", avatar: "short", avatarHeightScale: 0.9, serverSeq: 5,
    rotation: 0, position: [4, 5, 6] })!;
  assert.equal(legacy.peer.avatarHeightScale, 0.9);
  assert.equal(legacy.peer.motion, first.peer.motion);
});

it("drops a live friend roster when access is revoked without waiting for another claim", t => {
  const roomId = "1/visit/" + "ab".repeat(16);
  const f = fixture(t, 10_000, roomId);
  f.ready(1);
  f.socket.emit(events.roomError, { roomId: "1/home/other", code: "invalid_room" });
  assert.equal(f.statuses[f.statuses.length - 1], "online");
  f.socket.emit(events.roomError, { roomId, code: "invalid_room" });
  assert.equal(f.statuses[f.statuses.length - 1], "failed");
  assert.deepEqual(f.renders[f.renders.length - 1], {});
  f.socket.emit(events.newUser, { id: "late", userData: { nickname: "stale" } });
  assert.deepEqual(f.renders[f.renders.length - 1], {});
});
