import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { buildRoomLevel, patchRoomObject } from "../../src/features/world-builder/level";
import { RoomSaveQueue } from "../../src/features/world-builder/roomSync";
import { loadRoomProgramState, saveRoomProgramState, loadPendingRoomEdit, savePendingRoomEdit } from "../../src/features/world-builder/storage";
import type { RoomProgramState, RoomAssetInstance } from "../../src/features/world-builder/types";

const start: RoomAssetInstance = {
  id: "start", kind: "cube", physics: "spawn", label: "Start", color: "#abc",
  position: [0, 1, 2], scale: [4, 1, 4], rotation: [0, 0, 0],
};
const wall: RoomAssetInstance = {
  ...start, id: "wall", physics: "solid", position: [4, 2, 2], scale: [0.5, 4, 6],
};
const level: RoomProgramState = {
  version: 3, environmentId: "studio-grid", updatedAt: 1, objects: [start, wall],
};

describe("room physics", () => {
  it("ignores legacy objects and decoration and respects cube dimensions", () => {
    for (const version of [1, 2] as const) {
      assert.deepEqual(buildRoomLevel({ ...level, version }), { blocks: [], spawn: [0, 2, 0], problem: undefined });
    }
    const built = buildRoomLevel({ ...level, objects: [...level.objects, { ...wall, id: "art", physics: undefined }] });
    assert.deepEqual(built.spawn, [0, 3.65, 2]);
    assert.equal(built.blocks.length, 2);
    assert.deepEqual(built.blocks[1].halfSize, [0.25, 2, 3]);
  });

  it("checks overhead space for rotated walls and falls back above an unmarked stack", () => {
    const across: RoomAssetInstance = { ...wall, rotation: [0, Math.PI/2, 0] };
    assert.match(buildRoomLevel({ version: 3, objects: [start, across] }).problem!, /obstruction/);
    const stack = { ...start, physics: "solid" as const, scale: [-5, 2, 5] as typeof start.scale };
    assert.deepEqual(buildRoomLevel({ version: 3, objects: [stack] }).spawn, [0, 4.15, 0]);
  });

  it("rejects unsafe or malformed shapes before handing them to Rapier", () => {
    for (const patch of [
      { rotation: [0, 1, 0.2] }, { position: [37, 0, 0] }, { position: [0, -5, 0] },
      { kind: "sphere" }, { scale: [6, 0, 3] }, { scale: [4, NaN, 8] }, { position: [0, Infinity, 0] },
      { scale: [100, 3, 6] }, { physics: "other" },
    ]) {
      const bad = { ...start, ...patch } as RoomAssetInstance;
      const built = buildRoomLevel({ version: 3, objects: [bad] });
      assert.ok(built.problem);
      assert.deepEqual(built.blocks, []);
    }
    assert.ok(buildRoomLevel({ version: 3, objects: [start, { ...start, id: "b" }] }).problem);
    assert.ok(buildRoomLevel({ version: 3, objects: [start, start] }).problem);
  });

  it("moves the spawn atomically without changing its old platform or input in place", () => {
    const objects = patchRoomObject(level.objects, "wall", { physics: "spawn" });
    assert.equal(objects[0].physics, "solid");
    assert.equal(objects[1].physics, "spawn");
    assert.deepEqual(objects[1].scale, [2, 4, 6]);
    assert.deepEqual(start.scale, [4, 1, 4]);
    assert.equal(start.physics, "spawn");
  });

  it("blocks invalid drafts, legacy servers and downgrades before any write", () => {
    const queue = new RoomSaveQueue("4");
    queue.setAccess(true, true);
    const previous = { version: 2 as const, environmentId: level.environmentId, updatedAt: 1, objects: [] };
    const snapshot = { roomId: "4", state: previous, serverRevision: 3 };
    queue.receive(snapshot);
    queue.edit(level);
    assert.match(queue.draftProblem!, /server/);
    assert.equal(queue.poll(0), undefined);
    queue.receive({ ...snapshot, maxWriterVersion: 3 });
    queue.edit({ ...level, objects: [start, { ...wall, position: [1, 2, 2] }] });
    assert.match(queue.draftProblem!, /obstruction/);
    assert.equal(queue.poll(0), undefined);
    queue.edit(level);
    assert.deepEqual(queue.poll(0), { roomId: "4", state: level, serverRevision: 3, writerVersion: 3 });
    queue.receive({ ...snapshot, state: level, serverRevision: 4, maxWriterVersion: 3, sourceClientId: "me" }, "me");
    queue.edit(previous);
    assert.match(queue.draftProblem!, /upgraded/);
    assert.equal(queue.poll(10_000), undefined);
    assert.equal(queue.useServer(), level);
  });

  it("separates level snapshots from writes by older tabs and keeps pending v3 edits", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    const storage = new Map<string, string>();
    const local = { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) };
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: local, sessionStorage: local } });
    try {
      saveRoomProgramState("7", level);
      saveRoomProgramState("7", { ...level, version: 2, objects: [] });
      assert.deepEqual(loadRoomProgramState("7"), level);
      assert.ok(savePendingRoomEdit("7", level));
      assert.deepEqual(loadPendingRoomEdit("7"), level);
    } finally {
      if (original) Object.defineProperty(globalThis, "window", original);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});
