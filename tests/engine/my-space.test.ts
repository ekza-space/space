import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test, type TestContext } from "node:test";
import { worldFor } from "../../src/analytics/first-party/session";
import { homeHash, homeRoute, type HomeAction } from "../../src/features/my-space/model";
import type { PlanetResponse } from "../../src/features/planets/model";
import { PlanetSession } from "../../src/features/planets/session";
import { bookmark, invitation } from "../../src/features/portal-hall/servers";
import type { RealtimeSocket } from "../../src/realtime/protocol";

const invite = "01ab".repeat(8);
const origin = "https://space.ekza.io";

test("home links are unlisted and never become telemetry dimensions or public pins", () => {
  const hash = homeHash(invite);
  const url = origin + "/space/1" + hash;
  assert.deepEqual(homeRoute(hash), { kind: "visit", invite });
  assert.equal(homeRoute("#my-space")?.kind, "mine");
  assert.equal(homeRoute("#planet=1"), undefined);
  assert.deepEqual(invitation(url, origin), { kind: "room", room: "1", hash });
  assert.equal(bookmark(url, origin), null);
  assert.equal(invitation(origin + "/space/2" + hash, origin), null);
  assert.equal(worldFor("/space/1", hash), "home");
  for (const bad of [invite.slice(1), "0".repeat(32), invite.toUpperCase(), invite+"?token", "", "alice"]) {
    assert.equal(homeRoute(homeHash(bad))?.kind, "invalid");
    assert.equal(invitation(origin + "/space/1" + homeHash(bad), origin), null);
  }
});

const room = (revision: number, mine = true) => ({
  now: Date.now(), room: { id: 1, revision, mine, until: 0 }, layout: [], strokes: [],
});

function fixture(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: new EventTarget() });
  const session = new PlanetSession(1, invite);
  const socket = Object.assign(new EventEmitter(), { connected: true, timeout() { return this; } });
  const actions: HomeAction[] = [];
  const replies: ((value: PlanetResponse) => void)[] = [];
  socket.on("planet request", () => assert.fail("home accessed the trial store"));
  socket.on("home request", (payload, ack) => {
    actions.push(payload);
    replies.push(reply => ack(null, reply));
  });
  const bind = () => session.bind(socket as unknown as RealtimeSocket);
  let stop = bind();
  t.after(() => {
    stop();
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });
  return { session, socket, actions, replies, reconnect: () => { stop(); stop = bind(); } };
}

test("a visitor never rents a planet and only receives changes in the invited room", t => {
  const { session, socket, actions, replies } = fixture(t);
  replies[0](room(0, false));
  session.furnish();
  session.openWall();
  session.rent(1, () => assert.fail());
  session.release(0, () => assert.fail());
  socket.emit("planet changed", 1);
  socket.emit("home changed", "b".repeat(32));
  assert.equal(session.snapshot().panel, undefined);
  assert.deepEqual(actions, [{ op: "open", invite }]);
  socket.emit("home changed", invite);
  replies[1](room(2, false));
  assert.equal(session.snapshot().room?.revision, 2);
});

test("interrupted edits wait for a fresh owner check and late acknowledgements cannot commit them", t => {
  const { session, actions, replies, reconnect } = fixture(t);
  replies[0](room(3));
  session.furnish();
  session.place("cloud-sofa");
  const layout = session.snapshot().draft!.objects;
  session.saveLayout();
  assert.deepEqual(actions[1], { op: "furnish", invite, revision: 3, layout });
  reconnect();
  replies[1](room(4));
  session.saveLayout();
  assert.equal(actions.length, 3);
  assert.deepEqual(session.snapshot().draft?.objects, layout);
  replies[2](room(3));
  session.saveLayout();
  replies[3]({ error: "conflict" });
  replies[4](room(4));
  session.saveLayout();
  assert.equal(actions.length, 5);
  session.closeWall();
  session.openWall();
  session.save(4, []);
  assert.deepEqual(actions[5], { op: "paint", revision: 4, invite, strokes: [] });
  replies[5]({ error: "login_required" });
  assert.equal(session.snapshot().room?.mine, false);
  assert.equal(session.snapshot().panel, undefined);
});
