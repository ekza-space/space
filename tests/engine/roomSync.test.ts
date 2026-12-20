import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ROOM_ACK_TIMEOUT,
  ROOM_WRITE_INTERVAL,
  RoomSaveQueue,
} from "../../src/features/world-builder/roomSync";
import { loadPendingRoomEdit, savePendingRoomEdit } from "../../src/features/world-builder/storage";
import type { RoomProgramState } from "../../src/features/world-builder/types";
import type { RoomProgramSyncPayload } from "../../src/realtime/protocol";

const room = (updatedAt: number): RoomProgramState => ({
  version: 2, environmentId: "studio-grid", updatedAt,
  objects: Array.from({ length: 200 }, (_, i) => ({
    id: String(i), kind: "cube", label: "Box", color: "#fff",
    position: [i, updatedAt, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
  })),
});

function snapshot(serverRevision: number, sourceClientId?: string): RoomProgramSyncPayload {
  return { roomId: "7", state: room(serverRevision), serverRevision, sourceClientId };
}

function joined() {
  const queue = new RoomSaveQueue("7");
  queue.setAccess(true, true);
  queue.receive(snapshot(5));
  return queue;
}

describe("room editor sync", () => {
  it("holds a 10 second drag and sends one final snapshot for 200 objects", () => {
    const queue = joined();
    queue.setDragging(true);
    for (let ms = 0; ms < 10000; ms += 16) {
      assert.equal(queue.poll(ms), undefined);
    }
    const final = room(88);
    queue.edit(final);
    assert.equal(queue.poll(10_000), undefined);
    queue.setDragging(false);
    assert.deepEqual(queue.poll(10_000), {
      roomId: "7", writerVersion: 2, state: final, serverRevision: 5,
    });
    assert.equal(queue.poll(10_299), undefined);
    assert.equal(queue.receive(snapshot(6, "me"), "me"), undefined);
    assert.equal(queue.status, "saved");
    assert.equal(queue.poll(10_300), undefined);
  });

  it("coalesces changes while awaiting the server echo and respects two writes per second", () => {
    const queue = joined();
    queue.edit(room(1));
    assert.ok(queue.poll(0));
    queue.edit(room(2));
    const last = room(3);
    queue.edit(last);
    assert.equal(queue.poll(299), undefined);
    queue.receive(snapshot(6, "me"), "me");
    assert.equal(queue.pending, last);
    assert.equal(queue.poll(300), undefined);
    assert.equal(queue.poll(ROOM_WRITE_INTERVAL - 1), undefined);
    assert.deepEqual(queue.poll(ROOM_WRITE_INTERVAL), {
      roomId: "7", state: last, writerVersion: 2, serverRevision: 6,
    });
    queue.edit(room(4));
    assert.equal(queue.poll(2_000), undefined, "one write in flight even on slow connections");
  });

  it("preserves the latest local change on rejection until an explicit retry or discard", () => {
    const queue = joined();
    queue.edit(room(1));
    queue.poll(0);
    const last = room(2);
    queue.edit(last);
    assert.equal(queue.receive({ ...snapshot(6), rejected: "stale_revision" }), undefined);
    assert.equal(queue.status, "stale_revision");
    assert.equal(queue.pending, last);
    assert.equal(queue.poll(2_000), undefined);
    queue.retry();
    assert.deepEqual(queue.poll(2_100), {
      roomId: "7", state: last, writerVersion: 2, serverRevision: 6,
    });
    const foreign = snapshot(7, "other");
    assert.equal(queue.receive(foreign, "me"), undefined);
    assert.equal(queue.status, "stale_revision");
    assert.equal(queue.useServer(), foreign.state);
    assert.equal(queue.status, "saved");
    assert.equal(queue.pending, null);
  });

  it("never erases an active transform when a second editor saves first", () => {
    const queue = joined();
    queue.setDragging(true);
    assert.equal(queue.receive(snapshot(6, "other"), "me"), undefined);
    assert.equal(queue.canResolve, false);
    queue.setDragging(false);
    queue.edit(room(8));
    assert.equal(queue.takeDeferredSnapshot(), undefined);
    assert.equal(queue.poll(10_000), undefined);
    assert.equal(queue.status, "stale_revision");
    assert.equal(queue.canResolve, true);
  });

  it("applies the newest remote change after a gesture without a local patch", () => {
    const queue = joined();
    queue.setDragging(true);
    queue.receive(snapshot(6, "other"), "me");
    const latest = snapshot(7, "other");
    queue.receive(latest, "me");
    assert.equal(queue.takeDeferredSnapshot(), undefined);
    queue.setDragging(false);
    assert.equal(queue.takeDeferredSnapshot(), latest.state);
    assert.equal(queue.status, "saved");
    assert.equal(queue.takeDeferredSnapshot(), undefined);
    assert.equal(queue.poll(10_000), undefined);
  });

  it("drops old room replies and never writes after loss of presence or rights", () => {
    const queue = joined();
    queue.edit(room(1));
    queue.setAccess(false, true);
    queue.retry();
    assert.equal(queue.poll(1), undefined);
    queue.setAccess(true, false);
    queue.retry();
    assert.equal(queue.poll(2), undefined);
    queue.setAccess(true, true);
    assert.equal(queue.poll(3), undefined, "auth changes do not grant implicit consent to upload a draft");
    queue.retry();
    assert.ok(queue.poll(4));
    queue.disconnect();
    assert.equal(queue.revision, undefined);
    queue.setAccess(true, true);
    queue.retry();
    assert.equal(queue.poll(30_000), undefined);
    const remote = snapshot(7);
    queue.receive(remote);
    assert.equal(queue.status, "stale_revision");
    assert.equal(queue.receive({ ...snapshot(99, "me"), roomId: "19" }, "me"), undefined);
    assert.equal(queue.receive({ ...snapshot(5), rejected: "stale_revision" }), undefined);
    assert.equal(queue.revision, 7);
    assert.equal(queue.useServer(), remote.state);
  });

  it("recovers a missed ack through a snapshot request without replaying writes", () => {
    const queue = joined();
    queue.edit(room(1));
    queue.poll(0);
    assert.equal(queue.poll(ROOM_ACK_TIMEOUT), "refresh");
    assert.equal(queue.status, "timeout");
    assert.equal(queue.canResolve, false);
    assert.equal(queue.poll(ROOM_ACK_TIMEOUT + 1), undefined);
    queue.receive(snapshot(6));
    assert.equal(queue.canResolve, true);
    assert.equal(queue.poll(ROOM_ACK_TIMEOUT + 2), undefined);
  });

  it("keeps edits on room errors and ignores errors from unrelated join claims", () => {
    const queue = joined();
    const draft = room(3);
    queue.edit(draft);
    queue.poll(0);
    queue.reject({ roomId: "7", claimId: 12, code: "forbidden" });
    queue.reject({ roomId: "8", code: "invalid_state" });
    assert.equal(queue.status, "saving");
    queue.reject({ roomId: "7", code: "rate_limited" });
    assert.equal(queue.pending, draft);
    assert.equal(queue.status, "rate_limited");
    queue.retry();
    assert.equal(queue.poll(300), undefined);
    assert.ok(queue.poll(600));
    queue.receive({ ...snapshot(5), rejected: "storage_failed" });
    assert.equal(queue.status, "storage_failed");
    assert.equal(queue.pending, draft);
  });

  it("recovers unsent edits per room without uploading them on sign-in", () => {
    const values = new Map<string, string>();
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", { configurable: true, value: { sessionStorage: {
      setItem: (key: string, value: string) => values.set(key, value),
      getItem: (key: string) => values.get(key),
      removeItem: (key: string) => values.delete(key),
    } } });
    try {
      const draft = room(1);
      savePendingRoomEdit("7", draft);
      assert.equal(loadPendingRoomEdit("8"), null);
      const queue = new RoomSaveQueue("7");
      queue.edit(loadPendingRoomEdit("7")!);
      queue.receive(snapshot(6));
      queue.setAccess(true, true);
      assert.deepEqual(queue.pending, draft);
      assert.equal(queue.poll(1000), undefined);
      savePendingRoomEdit("7", null);
      assert.equal(loadPendingRoomEdit("7"), null);
    } finally {
      if (original) Object.defineProperty(globalThis, "window", original);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});
