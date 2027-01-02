import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { worldFor } from "../../src/analytics/first-party/session";
import { FriendSession, onlineFirst, relation, type Directory, type Reply } from "../../src/features/friends/session";
import { homeRoute } from "../../src/features/my-space/model";
import { invitation } from "../../src/features/portal-hall/servers";
import { REALTIME_EVENTS as events, type RealtimeSocket } from "../../src/realtime/protocol";

const empty: Directory = { friends: [], incoming: [], outgoing: [], settings: { visits: true, online: true } };
const person = { displayName: "One", handle: "player", tag: "10000001" };
const friend = { ...person, online: true, canVisit: true };
const directory = { ...empty, friends: [friend] };
const visit = "ab".repeat(16);

function fixture() {
  const socket = Object.assign(new EventEmitter(), { connected: true, timeout() { return this; } });
  const calls: { action: object; reply: (value: Reply) => void; timeout: () => void }[] = [];
  socket.on(events.friendsRequest, (action, ack) => {
    calls.push({ action, reply: value => ack(null, value), timeout: () => ack(new Error("timeout")) });
  });
  const session = new FriendSession(socket as unknown as RealtimeSocket, "verified");
  const stop = session.bind();
  return { session, calls, socket, stop };
}

test("personal visits are never guest shortcuts or analytics labels", () => {
  const hash = "#visit=" + visit;
  const origin = "https://space.ekza.io";
  assert.deepEqual(homeRoute(hash), { kind: "friend", invite: visit });
  assert.equal(worldFor("/space/1", hash), "home");
  assert.equal(invitation(origin + "/space/1" + hash, origin), null);
  for (const code of ["", "0".repeat(32), visit + "?", "someone", visit.toUpperCase()]) {
    assert.equal(homeRoute("#visit=" + code)?.kind, "invalid");
  }
});

test("relationships follow the stable tag and the online sort leaves input untouched", () => {
  assert.equal(relation(directory, person.tag), "friend");
  assert.equal(relation({ ...empty, incoming: [person] }, person.tag), "incoming");
  assert.equal(relation({ ...empty, outgoing: [person] }, person.tag), "outgoing");
  assert.equal(relation(directory, "20000000"), "unknown");
  const list = [{ ...friend, displayName: "First", online: false, tag: "10000002" }, friend];
  assert.equal(onlineFirst(list)[0].tag, friend.tag);
  assert.notEqual(list[0].tag, friend.tag);
});

test("multiple invalidations coalesce and late list replies cannot undo acceptance", () => {
  const { session, calls, socket, stop } = fixture();
  calls[0].reply({ ...empty, incoming: [person] });
  socket.emit(events.friendsChanged, true);
  session.act({ op: "accept", tag: friend.tag });
  session.act({ op: "decline", tag: friend.tag });
  assert.deepEqual(calls[2].action, { accountId: "verified", op: "accept", tag: friend.tag });
  socket.emit(events.friendsChanged, true);
  socket.emit(events.friendsChanged, true);
  calls[2].reply(directory);
  calls[1].reply(empty);
  assert.deepEqual(session.snapshot().data, directory);
  assert.equal(calls.length, 4);
  calls[3].reply(empty);
  assert.deepEqual(session.snapshot().data, empty);
  stop();
  assert.equal(socket.listenerCount(events.friendsChanged), 0);
});

test("a timed out write is read back once and a signed-out visit cannot navigate", () => {
  const { session, calls, socket, stop } = fixture();
  calls[0].reply(empty);
  session.act({ op: "request", tag: friend.tag });
  calls[1].timeout();
  assert.equal(session.snapshot().error, "unavailable");
  assert.deepEqual(calls[2].action, { accountId: "verified", op: "list" });
  calls[2].reply(directory);
  session.act({ op: "visit", tag: friend.tag }, () => assert.fail("stale visit"));
  socket.emit("disconnect");
  calls[3].reply({ visit });
  assert.equal(session.snapshot().data, undefined);
  stop();
});
