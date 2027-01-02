import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { destination, gameHash, newDuel, type Destination } from "../../src/features/friends/invitations";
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

test("play routes are fixed and a private duel never puts the pairing key in a URL", () => {
  const match = newDuel();
  assert.match(match.arena!, /^[0-9a-f]{32}$/);
  assert.deepEqual(destination("duel", match.arena), match);
  assert.equal(gameHash(match), "#duel");
  assert.equal(gameHash({ game: "life" }), "#life");
  assert.equal(gameHash(destination("nightshift", "eu-2.ABCDEFGHJK23")!), "#nightshift=eu-2.ABCDEFGHJK23");
  for (const [game, arena] of [
    ["life", "external"], ["duel", "#duel"], ["nightshift", "https://example.org"],
    ["nightshift", "eu.123"], ["nightshift", "eu.ABCDEFGHJK23#"], ["#kids"], ["https://example.org"]
  ]) assert.equal(destination(game, arena), undefined);
});

test("only the tab that issued the game invitation cancels it on leaving", () => {
  const { session, calls, socket, stop } = fixture();
  const offer = { id: visit, tag: friend.tag, sent: true, game: "life" as const, ttl: 120 };
  calls[0].reply({ ...directory, games: [offer] });
  session.leaveGame();
  assert.equal(calls.length, 1);
  session.act({ op: "play", tag: friend.tag, game: "life" });
  calls[1].reply({ ...directory, games: [offer] });
  socket.emit(events.gameDeclined, "other");
  assert.equal(session.snapshot().declined, undefined);
  socket.emit(events.gameDeclined, offer.id);
  assert.equal(session.snapshot().declined, friend.tag);
  session.leaveGame();
  session.leaveGame();
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2].action, { accountId: "verified", op: "leave_game" });
  stop();
});

test("only a valid join acknowledgment can open a game, once, on the accepting device", () => {
  const { session, calls, socket, stop } = fixture();
  const action = { op: "join_game", invitation: visit } as const;
  const accepted: Destination[] = [];
  const join = () => session.act(action, (_, target) => { if (target) accepted.push(target); });
  calls[0].reply(directory);
  join();
  join();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].action, { accountId: "verified", ...action });
  calls[1].reply({ game: "duel", arena: "#home=" + visit });
  assert.equal(accepted.length, 0);
  calls[2].reply(directory);
  join();
  calls[3].reply({ game: "duel", arena: visit });
  assert.deepEqual(accepted, [{ game: "duel", arena: visit }]);
  calls[4].reply(directory);
  join();
  socket.emit("disconnect");
  calls[5].reply({ game: "life" });
  assert.equal(accepted.length, 1);
  stop();
});
