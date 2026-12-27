import { test } from "node:test";
import assert from "node:assert/strict";
import { ClubFloor, layout } from "../../src/features/academy/chess/clubFloor";
import type { Table } from "../../src/features/academy/chess/match";

function table(slot: number): Table {
  return {
    id: 100 + slot,
    slot,
    white: { id: "a", name: "A" },
    black: null,
    fen: "",
    ply: 0,
    last: null,
    result: null,
  };
}

test("all 24 places are unique and the same game stays put as neighbours leave", () => {
  const full = layout(
    Array.from({ length: 24 }, (_, i) => table(i)),
    24,
  );
  assert.equal(new Set(full.desks.map((d) => [d.x, d.z].join())).size, 24);
  for (const desk of full.desks) {
    const reduced = layout([table(desk.slot)], 24);
    assert.deepEqual(reduced.desks[desk.slot], desk);
    assert.ok(reduced.scale <= full.scale);
  }
  assert.equal(layout([], 24).desks.length, 3);
  assert.equal(layout([table(0), table(1), table(2)], 24).desks.length, 8);
});

test("sprint stops at a table, then the visitor can round the chair and approach another table", () => {
  const floor = new ClubFloor();
  assert.equal(floor.nearest(), undefined);
  floor.keys.add("ShiftRight");
  floor.keys.add("KeyW");
  assert.equal(floor.step(0.02), "run");
  for (let i = 0; i < 60; i++) floor.step(0.02);
  assert.equal(floor.nearest(), 0);
  assert.ok(floor.z > 1.2);
  assert.equal(floor.step(0.02), "idle");
  floor.reset();
  floor.stick.x = 1;
  for (let i = 0; i < 46; i++) floor.step(0.02);
  assert.equal(floor.nearest(), 2);
  floor.reset();
  assert.equal(floor.step(0.02), "idle");
  floor.az = Math.PI / 2;
  floor.keys.add("ArrowDown");
  assert.equal(floor.step(0.02), "walk");
  assert.ok(floor.x > 4.25);
});

test("the railing bounds the player and camera even after a long frame or a room resize", () => {
  for (const n of [0, 3, 8, 14, 24]) {
    const floor = new ClubFloor();
    floor.plan = layout(
      Array.from({ length: n }, (_, i) => table(i)),
      24,
    );
    floor.keys.add("KeyS");
    for (let i = 0; i < 36; i++) {
      floor.az = (i * Math.PI) / 18;
      floor.x = Math.sin(floor.az) * 100;
      floor.z = Math.cos(floor.az) * 100;
      floor.step(10);
      const distance = floor.cameraOffset(4);
      assert.ok(distance > 0 && distance <= 4);
      const x = floor.x + Math.sin(floor.az) * distance;
      const z = floor.z + Math.cos(floor.az) * distance;
      const scale = floor.plan.scale;
      assert.ok(Math.hypot(x / (6.9 * scale), (z - 0.35 * scale) / (5.15 * scale)) < 1);
    }
  }
});
