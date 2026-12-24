import { test } from "node:test";
import assert from "node:assert/strict";
import {
  crown,
  ForestSession,
  full,
  patches,
  regrow,
  saveKey,
  type Patch,
} from "../../src/features/mushroom-forest/session";
import {
  bridgeHalf,
  deck,
  edge,
  gate,
  gateY,
  insideGate,
  ground,
  meadow,
  riverZ,
  shore,
  spawnAt,
  summit,
} from "../../src/features/mushroom-forest/valley";

const now = 1_800_000_000_000;
function storage() {
  let value: string | null = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => {
        assert.equal(key, saveKey);
        return value;
      },
      setItem: (key: string, data: string) => {
        assert.equal(key, saveKey);
        value = data;
      },
    },
  });
}
function walk(s: ForestSession, p: Patch, time = now) {
  s.visit([p.x, p.y + 1.25, p.z], 0, time);
}

test("all patches lie on dry land, the river crosses under the bridge and the lookout towers above the lake", () => {
  for (const { x, z } of patches) {
    assert.ok(shore(x, z) > 2 && Math.max(Math.abs(x), Math.abs(z)) < edge - 3);
  }
  for (const z of [riverZ - bridgeHalf, riverZ + bridgeHalf])
    assert.ok(Math.abs(deck(z) - ground(0, z)) < 0.4);
  assert.ok(ground(0, riverZ) < 0 && ground(24, 2) < 0 && crown.y > 18);
});

test("the meadow portal accepts a walk through its opening and keeps the trail and landings clear", () => {
  assert.ok(insideGate(spawnAt(gate)));
  assert.ok(!insideGate([gate.x, gateY + gate.height, gate.z]));
  assert.ok(
    !insideGate([gate.x + gate.width * Math.cos(gate.yaw), gateY, gate.z - gate.width * Math.sin(gate.yaw)]),
  );
  assert.ok(!insideGate(spawnAt(meadow)));
  for (const p of patches) assert.ok(!insideGate(spawnAt(p)));
  for (let i = 0; i <= 100; i++) {
    const f = i / 100;
    assert.ok(!insideGate(spawnAt({ x: patches[0].x * f, z: meadow.z + (patches[0].z - meadow.z) * f })));
  }
});

test("the map tracks the player after the crown and keeps coordinates out of the saved basket", () => {
  storage();
  const s = new ForestSession(now);
  for (const patch of patches.slice(0, 9)) walk(s, patch);
  walk(s, crown);
  assert.ok(s.snapshot().won);
  let updates = 0;
  const stop = s.subscribe(() => updates++);
  s.visit([5, 2, 9], Math.PI / 2, now);
  assert.deepEqual([s.x, s.z, s.yaw], [5, 9, Math.PI / 2]);
  assert.equal(updates, 0);
  s.guide(true);
  s.visit([1, 2, 3], 0, now);
  assert.equal(s.x, 5);
  s.focus = gate;
  s.travel(meadow);
  assert.deepEqual([s.x, s.z, s.yaw, s.focus], [meadow.x, meadow.z, 0, null]);
  assert.equal(new ForestSession(now).snapshot().crowns, 1);
  assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem(saveKey)!)).sort(), [
    "basket",
    "crowns",
    "picked",
    "won",
  ]);
  stop();
});

test("walking picks once, sprouts persist, water speeds growth and stepping away re-arms a patch", () => {
  storage();
  const s = new ForestSession(now);
  const first = patches[0];
  s.visit(spawnAt(meadow), 0, now);
  assert.equal(s.target, first);
  walk(s, first);
  walk(s, first);
  assert.deepEqual(s.snapshot().basket, [1, 0, 0]);
  const next = new ForestSession(now + 100);
  walk(next, first, now + 100);
  assert.equal(next.snapshot().sprout, first.id);
  next.water(now + 100);
  walk(next, first, now + 1500);
  assert.deepEqual(next.snapshot().basket, [1, 0, 0]);
  next.visit(spawnAt(meadow), 0, now + 1600);
  walk(next, first, now + 1700);
  assert.deepEqual(next.snapshot().basket, [2, 0, 0]);
  walk(new ForestSession(now + regrow + 2000), first, now + regrow + 2000);
  assert.deepEqual(new ForestSession(now + regrow + 2100).snapshot().basket, [3, 0, 0]);
});

test("a naturally regrown patch cannot be harvested by standing still", () => {
  storage();
  const s = new ForestSession(now);
  walk(s, patches[1]);
  walk(s, patches[1], now + regrow + 1);
  assert.deepEqual(s.snapshot().basket, [0, 1, 0]);
  s.visit(spawnAt(meadow), 0, now + regrow + 2);
  walk(s, patches[1], now + regrow + 3);
  assert.deepEqual(s.snapshot().basket, [0, 2, 0]);
});

test("a complete basket unlocks exactly one summit crown, replay keeps trophies", () => {
  storage();
  const s = new ForestSession(now);
  walk(s, crown);
  assert.equal(s.snapshot().won, false);
  s.guide(true);
  walk(s, patches[0]);
  assert.deepEqual(s.snapshot().basket, [0, 0, 0]);
  s.guide(false);
  for (const patch of patches.slice(0, 9)) walk(s, patch);
  assert.ok(full(s.snapshot()));
  s.visit(spawnAt(meadow), 0, now);
  assert.equal(s.target, crown);
  s.travel(summit);
  walk(s, crown);
  walk(s, crown);
  const loaded = new ForestSession(now);
  assert.equal(loaded.snapshot().won, true);
  assert.equal(loaded.snapshot().crowns, 1);
  loaded.again();
  assert.equal(loaded.snapshot().won, false);
  assert.equal(loaded.snapshot().crowns, 1);
  assert.deepEqual(loaded.snapshot().basket, [0, 0, 0]);
});

test("damaged data or disabled browser storage never blocks play", () => {
  storage();
  localStorage.setItem(saveKey, '{"basket":[3,3,4],"crowns":3000,"won":true,"picked":[]}');
  assert.deepEqual(new ForestSession(now).snapshot().basket, [0, 0, 0]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw Error("disabled");
    },
  });
  const s = new ForestSession(now);
  walk(s, patches[0]);
  assert.equal(s.snapshot().saved, false);
  assert.equal(s.snapshot().basket[0], 1);
});
