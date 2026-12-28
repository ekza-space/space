import { test } from "node:test";
import assert from "node:assert/strict";
import { colony, Field, index, shape, width, depth } from "../../src/features/life/model";
import { Life } from "../../src/features/life/session";
import { invitation } from "../../src/features/portal-hall/servers";

function living(f: Field) {
  return Array.from(f.cells).flatMap((a, i) => (a > 0 ? [i] : []));
}

test("Life uses all eight neighbours and simultaneous toroidal updates", () => {
  const field = new Field();
  field.stamp(
    [
      [0, 0],
      [1, 0],
      [-1, 0],
    ],
    0,
    0,
  );
  const initial = living(field);
  field.step();
  assert.equal(field.population, 3);
  assert.deepEqual(living(field), [0, width, (depth - 1) * width]);
  assert.ok(field.cells[width - 1] < 0);
  field.step();
  assert.deepEqual(living(field), initial);
  field.stamp(
    [
      [0, 0],
      [1, 0],
      [-1, 0],
    ],
    0,
    0,
    true,
  );
  field.step();
  assert.equal(field.population, 0);
});

test("Gliders wrap on both axes and rotate in quarter turns", () => {
  for (let turn = 0; turn < 4; turn++) {
    const field = new Field(),
      points = shape("glider", turn);
    const [dx, dz] = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ][turn];
    field.stamp(points, 0, 0);
    for (let i = 0; i < 4; i++) field.step();
    assert.deepEqual(
      living(field),
      points.map(([x, z]) => index(x + dx, z + dz)).sort((a, b) => a - b),
    );
  }
});

test("Pulsar and Gosper gun keep their periods, and ship moves", () => {
  const pulse = new Field(),
    gun = new Field(),
    ship = new Field();
  pulse.stamp(shape("pulsar"), 32, 24);
  gun.stamp(shape("gun"), 32, 18);
  ship.stamp(shape("ship"), 32, 24);
  const initial = living(pulse),
    base = living(gun);
  for (let i = 0; i < 3; i++) pulse.step();
  for (let i = 0; i < 30; i++) gun.step();
  for (let i = 0; i < 4; i++) ship.step();
  assert.deepEqual(living(pulse), initial);
  assert.equal(gun.population, base.length + 5);
  assert.ok(base.every((i) => gun.cells[i] > 0));
  assert.deepEqual(
    living(ship),
    shape("ship").map(([x, z]) => index(x + 30, z + 24)),
  );
});

test("Opening colony stays active and tracks live cells", () => {
  const field = colony();
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 100; j++) field.step();
    const before = living(field);
    assert.equal(field.population, before.length);
    assert.ok(field.population > 10);
    field.step();
    assert.notDeepEqual(living(field), before);
  }
});

test("Undo after evolution restores the pre-edit board, including its age and generation", () => {
  const game = new Life();
  game.tick(0.25);
  assert.equal(game.field.generation, 1);
  game.guide(true);
  game.tick(0.25);
  assert.equal(game.field.generation, 1);
  game.guide(false);
  const before = game.field.cells.slice();
  game.sprinkle();
  game.step();
  game.undo();
  assert.deepEqual(game.field.cells, before);
  assert.equal(game.field.generation, 1);
  assert.equal(game.playing, false);
  game.reset(true);
  game.choose("pen");
  game.put([0, 0]);
  game.put([1, 0], false);
  game.put([2, 0], false);
  game.undo();
  assert.equal(game.field.population, 0);
  game.undo();
  assert.deepEqual(game.field.cells, before);
});

test("Life invitations are limited to the main hall", () => {
  const host = "https://space.ekza.io";
  assert.deepEqual(invitation(host + "/space/1#life", host), { kind: "room", room: "1", hash: "#life" });
  assert.equal(invitation(host + "/space/2#life", host), null);
});

test("A quick drop places six distinct gliders and undoes as one action", () => {
  const game = new Life();
  game.reset(true);
  game.sprinkle();
  assert.equal(game.field.population, 30);
  assert.equal(game.drops.length, 6);
  game.undo();
  assert.equal(game.field.population, 0);
  assert.equal(game.drops.length, 0);
});

test("Leaving the glider experiment via undo restores the colony and the camera", () => {
  const life = new Life();
  const view = { ...life.view };
  const cells = life.field.cells.slice();
  life.experiment();
  assert.equal(life.field.population, 5);
  assert.equal(life.playing, false);
  assert.ok(life.view.zoom > 1);
  life.step();
  life.undo();
  assert.deepEqual(life.view, view);
  assert.deepEqual(life.field.cells, cells);
});
