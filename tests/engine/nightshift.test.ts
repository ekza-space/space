import { test } from "node:test";
import assert from "node:assert/strict";
import { blocked, dist, nests, relay, Routes, start, visible } from "../../src/features/nightshift/layout";
import { Nightshift, roundSeconds } from "../../src/features/nightshift/session";

function match() {
  const s = new Nightshift();
  s.start();
  return s;
}
function frames(s: Nightshift, n: number) {
  for (let i = 0; i < n; i++) s.tick(1 / 60);
}

test("all five spawns are clear and reachable from the initial lane", () => {
  const routes = new Routes();
  routes.update(start);
  for (const [x, z] of nests) {
    let p = { x, z };
    for (let i = 0; i < 80 && dist(p, start) > 0.8; i++) {
      assert.equal(blocked(p.x, p.z, 0.36), false);
      p = routes.next(p);
    }
    assert.ok(dist(p, start) < 0.8, "stranded sentry at " + x + "," + z);
  }
  assert.ok(!blocked(relay.x, relay.z, 0.36));
  const s = match();
  s.walk = 1;
  s.sprint = true;
  frames(s, 240);
  assert.ok(s.p.z > 0.93 && s.p.z < 1.05);
  s.strafe = 1;
  frames(s, 25);
  assert.ok(s.p.x > 1.5 && !blocked(s.p.x, s.p.z, 0.36));
});

test("automatic fire consumes rounds, a reload is finite and pause releases input", () => {
  const s = match();
  s.trigger = true;
  frames(s, 18);
  assert.equal(s.hits, 3);
  assert.equal(s.kills, 1);
  assert.equal(s.mag[0], 27);
  s.load();
  frames(s, 12);
  assert.equal(s.mag[0], 27);
  s.walk = 1;
  s.aiming = true;
  const { elapsed, reload } = s;
  s.pause();
  frames(s, 300);
  assert.equal(s.elapsed, elapsed);
  assert.equal(s.reload, reload);
  assert.ok(!s.walk && !s.trigger && !s.aiming);
  s.start();
  frames(s, 101);
  assert.deepEqual(s.mag, [30, 5]);
  assert.deepEqual(s.reserve, [87, 20]);
});

test("scope, bolt delay, ammunition and the last guard decide a round", () => {
  const s = match();
  s.select(1);
  s.aiming = true;
  assert.equal(s.zoom, false);
  frames(s, 16);
  assert.equal(s.zoom, true);
  s.fire();
  s.fire();
  assert.equal(s.shots, 1);
  assert.equal(s.mag[1], 4);
  assert.equal(s.kills, 1);
  s.load();
  s.select(0);
  assert.equal(s.reload, 0);
  assert.equal(s.zoom, false);
  frames(s, 16);
  assert.equal(s.mag[1], 4);
  const last = match();
  last.bots.slice(1).forEach((b) => (b.health = 0));
  last.select(1);
  frames(last, 17);
  last.fire();
  frames(last, 1);
  assert.equal(last.mode, "won");
  assert.equal(last.wonByLink, false);
  assert.equal(last.kills, 5);
});

test("container walls intercept bullets and shield both sides from explosions", () => {
  const s = match(),
    enemy = s.bots[0];
  enemy.z = -3.2;
  assert.equal(visible(s.p, { ...enemy, y: 1.4 }), false);
  s.fire();
  assert.equal(s.hits, 0);
  s.bombs.push({ x: 0, z: 1, y: 0.3, vx: 0, vy: 0, vz: 0, fuse: 0.001 });
  frames(s, 1);
  assert.equal(enemy.health, 100);
  s.p.z = 1;
  s.bombs.push({ x: 0, z: -3.2, y: 0.3, vx: 0, vy: 0, vz: 0, fuse: 0.001 });
  frames(s, 1);
  assert.equal(s.health, 100);
  assert.equal(enemy.health, 0);
});

test("a grenade bounces, detonates once and can hurt the thrower", () => {
  const s = match();
  let blasts = 0;
  s.cue = (cue) => {
    if (cue === "blast") blasts++;
  };
  s.toss();
  s.toss();
  assert.equal(s.grenades, 1);
  frames(s, 49);
  assert.equal(s.bombs.length, 1);
  assert.ok(s.bombs[0].vy < 0);
  frames(s, 7);
  assert.ok(s.bombs[0].vy > 0);
  frames(s, 58);
  assert.equal(blasts, 1);
  assert.equal(s.bombs.length, 0);
  assert.equal(s.kills, 1);
  assert.equal(s.lastKill, "Grenade");
  s.p.z = 22;
  s.pitch = -1.245;
  s.yaw = Math.PI;
  s.toss();
  frames(s, 110);
  assert.equal(s.grenades, 0);
  assert.equal(blasts, 2);
  assert.equal(s.mode, "lost");
});

test("the east flank leads to an uplink win without eliminating every guard", () => {
  const s = match();
  s.sprint = true;
  s.walk = 1;
  for (const [x, z] of [
    [0, 5],
    [7, 5],
    [7, 0],
    [5.5, -1],
    [3.7, -6],
    [3.7, -12],
    [0, -16],
  ]) {
    for (let i = 0; i < 240 && dist(s.p, { x, z }) > 0.08; i++) {
      s.yaw = Math.atan2(x - s.p.x, s.p.z - z);
      frames(s, 1);
      assert.ok(!blocked(s.kitten.x, s.kitten.z, 0.34));
    }
    assert.ok(dist(s.p, s.kitten) < 6, "kitten got stuck on the east route");
    assert.ok(dist(s.p, { x, z }) <= 0.08);
  }
  s.walk = 0;
  assert.ok(s.capture > 0 && s.capture < 1);
  frames(s, 180);
  assert.equal(s.mode, "won");
  assert.equal(s.wonByLink, true);
  assert.equal(s.kills, 0);
});

test("Orbit Kitten interrupts a visible guard without taking a kill or firing the player's gun", () => {
  const s = match(),
    guard = s.bots[0];
  let shots = 0;
  s.cue = (cue) => {
    if (cue === "support") shots++;
  };
  frames(s, 84);
  assert.equal(shots, 1);
  assert.equal(s.kitten.target, guard);
  assert.ok(s.kitten.mark > 2 && guard.wait > 1.6);
  assert.ok(s.effects.some((e) => e.kind === "support"));
  assert.equal(guard.health, 100);
  assert.equal(s.hits, 0);
  assert.equal(s.kills, 0);
  assert.equal(s.shots, 0);
  assert.deepEqual(s.mag, [30, 5]);
  const marker = s.kitten.mark;
  s.pause();
  frames(s, 160);
  assert.equal(s.kitten.mark, marker);
  s.start();
  frames(s, 180);
  assert.equal(shots, 1);
  assert.equal(s.kitten.mark, 0);
  s.elapsed = roundSeconds;
  frames(s, 1);
  s.start();
  assert.equal(s.kitten.target, undefined);
  assert.equal(s.kitten.flash, 0);
});

test("Orbit Kitten respects cover even for a guard who was already spotted", () => {
  const s = match(),
    guard = s.bots[0];
  guard.z = -4;
  guard.seen = true;
  frames(s, 100);
  assert.ok(!visible({ ...s.kitten, y: 1.04 }, { ...guard, y: 1.32 }));
  assert.equal(s.kitten.target, undefined);
  assert.equal(s.kitten.mark, 0);
});

test("capture resets outside the ring, the clock expires and restart keeps subscribers", () => {
  const s = match();
  let renders = 0;
  const unsubscribe = s.subscribe(() => renders++),
    version = s.snapshot;
  Object.assign(s.p, relay);
  frames(s, 30);
  assert.ok(s.capture > 0);
  Object.assign(s.p, start);
  frames(s, 1);
  assert.equal(s.capture, 0);
  s.elapsed = roundSeconds - 0.01;
  frames(s, 3);
  assert.equal(s.mode, "lost");
  s.sound = false;
  s.start();
  s.fire();
  assert.equal(s.mode, "live");
  assert.equal(s.elapsed, 0);
  assert.equal(s.shots, 1);
  assert.equal(s.sound, false);
  assert.ok(version() > 0);
  assert.equal(s.snapshot, version);
  unsubscribe();
  const previous = renders;
  frames(s, 16);
  assert.equal(renders, previous);
});

test("guards can end an idle round and cannot shoot while paused", () => {
  const s = match();
  s.pause();
  frames(s, 3600);
  assert.equal(s.health, 100);
  s.start();
  frames(s, 3600);
  assert.equal(s.health, 0);
  assert.equal(s.mode, "lost");
});
