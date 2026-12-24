import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test, type TestContext } from "node:test";
import { index, UNIT } from "../../src/features/orbit-isles/model";
import { bindSandbox } from "../../src/features/orbit-isles/sandbox";
import { key, parseWorld, personalWorldPath, SANDBOX, WorldSession } from "../../src/features/orbit-isles/session";
import type { RealtimeSocket, SandboxEdit } from "../../src/realtime/protocol";

const pos = index(1, 4, 1);
const hole = index(-3, 3, 4);
const snapshot = (revision: number, cells: Record<string, number>) => ({ version: 1, revision, cells });
type Ack = (error: Error | null, result?: unknown) => void;

function fixture(t: TestContext) {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: page, configurable: true });
  const socket = Object.assign(new EventEmitter(), { connected: true, timeout() { return this; } });
  const reads: Ack[] = [];
  const writes: { edit: SandboxEdit; ack: Ack }[] = [];
  socket.on("sandbox sync", ack => reads.push(ack));
  socket.on("sandbox edit", (edit, ack) => writes.push({ edit, ack }));
  const session = new WorldSession(3, true);
  const stop = bindSandbox(socket as unknown as RealtimeSocket, session);
  t.after(() => {
    stop();
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  });
  return { session, reads, writes, socket, stop, page };
}

test("public sessions cannot load, publish, replace or reset personal data", t => {
  const store: string[] = [];
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (name: string) => { store.push(name); return "oi1-3AAE"; },
    setItem: () => assert.fail("unexpected local save"),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, "localStorage"); });
  const { session, reads, writes } = fixture(t);
  assert.equal(session.edit(pos, 4), false);
  reads[0](null, snapshot(1, { [hole]: 0 }));
  session.switchDraft("oi1-3AAE", () => assert.fail("unexpected account save"));
  assert.equal(session.preview("oi1-3AAE"), false);
  session.reset();
  session.undo();
  session.redo();
  assert.equal(session.snapshot().board[hole], 0);
  assert.equal(session.snapshot().board[0], 0);
  assert.deepEqual(writes, []);
  assert.deepEqual(store, []);
  assert.equal(new WorldSession(3).snapshot().board[0], 4);
  assert.deepEqual(store, [key(3)]);
  assert.notEqual(personalWorldPath(3), SANDBOX);
  assert.equal(parseWorld(personalWorldPath(3))?.link, "");
  assert.equal(parseWorld(personalWorldPath(3, "oi1-3AAE"))?.link, "oi1-3AAE");
});

test("only confirmed cells change terrain and missed revisions trigger a fresh snapshot", t => {
  const { session, reads, writes, socket } = fixture(t);
  reads[0](null, snapshot(0, {}));
  assert.equal(session.edit(index(2, 4, 5), 3), false);
  assert.equal(session.edit(pos, 4), true);
  assert.equal(session.edit(pos, 2), false);
  assert.deepEqual(writes[0].edit, { id: pos, from: 0, value: 4 });
  assert.equal(session.snapshot().board[pos], 0);
  assert.equal(session.snapshot().sandbox?.phase, "saving");
  writes[0].ack(null, { revision: 1, id: pos, value: 4 });
  assert.equal(session.snapshot().board[pos], 4);
  socket.emit("sandbox block", { revision: 1, id: pos, value: 0 });
  assert.equal(session.snapshot().board[pos], 4);
  socket.emit("sandbox block", { revision: 3, id: pos, value: 0 });
  assert.equal(session.snapshot().sandbox?.phase, "loading");
  assert.equal(session.edit(hole, 0), false);
  reads[1](null, snapshot(3, { [hole]: 0 }));
  assert.equal(session.snapshot().board[pos], 0);
  assert.equal(session.snapshot().board[hole], 0);
  session.player = [UNIT, 1.25, UNIT];
  socket.emit("sandbox block", { revision: 4, id: pos, value: 2 });
  assert.equal(session.snapshot().spawn, 1);
});

test("a failed save is read-only, retry resyncs and a late ack cannot edit a closed session", t => {
  const { session, reads, writes, stop, socket, page } = fixture(t);
  reads[0](null, snapshot(0, {}));
  session.edit(pos, 4);
  writes[0].ack(null, { error: "storage" });
  assert.equal(session.snapshot().sandbox?.phase, "unavailable");
  assert.equal(session.edit(pos, 4), false);
  session.snapshot().sandbox?.retry?.();
  reads[1](null, snapshot(1, { [index(0, 4, 5)]: 2 }));
  assert.equal(session.snapshot().sandbox?.phase, "unavailable");
  session.snapshot().sandbox?.retry?.();
  reads[2](null, snapshot(0, {}));
  assert.equal(session.edit(pos, 3), true);
  stop();
  writes[1].ack(null, { id: pos, value: 3, revision: 1 });
  page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(reads.length, 3);
  assert.equal(socket.listenerCount("sandbox block"), 0);
  assert.equal(session.snapshot().board[pos], 0);
});
