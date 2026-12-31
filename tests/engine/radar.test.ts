import test from "node:test";
import assert from "node:assert/strict";
import { Flight, generate, routes, solve } from "../../src/features/academy/radar/flight";
import { plot } from "../../src/features/academy/radar/plot";
import { academyRoom } from "../../src/features/academy/session";
import { invitation } from "../../src/features/portal-hall/servers";

function advance(game: Flight, seconds: number) {
  for (let i = 0; i < seconds * 20; i++) game.advance(0.05);
}
function lock(game: Flight) {
  game.enabled = true;
  game.scan();
  game.scan();
  assert.equal(game.snapshot().phase, "sweep");
  advance(game, 1.3);
  assert.equal(game.snapshot().phase, "second");
  game.scan();
  assert.equal(game.snapshot().phase, "decode");
}
function solveRadar(game: Flight) {
  lock(game);
  const { curve: q } = game.snapshot();
  for (const value of [q.b, q.d, ...(q.d < 0 ? [q.max] : [])]) {
    const { choices } = game.snapshot();
    assert.equal(new Set(choices).size, 3);
    assert.ok(choices.includes(value));
    game.answer(value);
  }
  assert.equal(game.snapshot().phase, "aim");
}
test("Parabola is a built-in Space 1 classroom link", () => {
  const base = "https://space.ekza.io";
  assert.equal(academyRoom("1", "#radar"), "radar");
  for (const [space, hash] of [
    ["2", "#radar"],
    ["1", "#radar2"],
  ]) {
    assert.equal(academyRoom(space, hash), null);
    assert.equal(invitation(base + "/space/" + space + hash, base), null);
  }
  assert.deepEqual(invitation(base + "/space/1#radar", base), { kind: "room", room: "1", hash: "#radar" });
});
test("two readings and the known coefficient give the same graph as the simulation", () => {
  const expected = [[16, 2, 6], [0, 5], [-12], [144, 1, 7], [49, 2.5, 6]];
  for (const [i, r] of routes.entries()) {
    const q = solve(r);
    assert.equal(q.height(0), r.h0);
    assert.equal(q.height(1), r.h1);
    assert.deepEqual([q.d, ...q.roots], expected[i]);
    for (const [w, h] of [
      [295, 195],
      [890, 651],
    ]) {
      const g = plot(q, w, h);
      for (const t of q.roots) {
        assert.equal(q.height(t), q.field);
        assert.equal(g.at(t)[1], g.y(q.field));
        assert.ok(Math.abs((g.x(t) - g.left) / g.sx - t) < 1e-8);
      }
    }
  }
});
test("all lessons can be completed and zero or negative D never creates two fake contacts", () => {
  for (const i of routes.keys()) {
    const game = new Flight();
    game.select(i);
    solveRadar(game);
    const q = game.snapshot().curve;
    if (i === 2) assert.equal(q.field, 21);
    game.aim(q.roots[q.roots.length - 1]);
    game.launch();
    advance(game, 4);
    assert.equal(game.snapshot().phase, "hit");
    assert.equal(game.snapshot().stars, 3);
    assert.equal(q.height(game.time), q.field);
  }
});
test("wrong guesses, a miss and a rewind teach the same signal without overwriting the best", () => {
  let saved = "";
  const store = {
    getItem: () => saved,
    setItem: (_: string, s: string) => {
      saved = s;
    },
  };
  const game = new Flight(store);
  solveRadar(game);
  game.aim(2);
  game.launch();
  advance(game, 3);
  assert.equal(new Flight(store).snapshot().index, 1);
  game.select(0);
  lock(game);
  game.answer(999);
  assert.equal(game.snapshot().errors, 0);
  game.answer(7);
  game.reveal();
  assert.equal(game.snapshot().wrong, 7);
  game.answer(8);
  game.answer(16);
  game.aim(3);
  game.launch();
  advance(game, 4);
  assert.equal(game.snapshot().phase, "miss");
  assert.equal(game.time, 3);
  game.retry();
  game.aim(6);
  game.launch();
  advance(game, 4);
  assert.equal(game.snapshot().stars, 1);
  assert.equal(new Flight(store).snapshot().scores[0], 3);
});
test("pause, background, slow motion and timeout never bypass an unsolved step", () => {
  const game = new Flight();
  game.select(2);
  lock(game);
  game.panel("book");
  advance(game, 20);
  game.answer(8);
  assert.equal(game.time, 1);
  game.panel();
  game.enabled = false;
  advance(game, 20);
  assert.equal(game.time, 1);
  game.enabled = true;
  game.slow();
  advance(game, 10);
  assert.ok(Math.abs(game.time - 1.15) < 1e-8);
  game.slow();
  advance(game, 55);
  assert.equal(game.snapshot().expired, true);
  game.retry();
  assert.equal(game.snapshot().phase, "decode");
  game.answer(8);
  game.answer(-12);
  assert.equal(game.snapshot().phase, "retune");
  game.launch();
  assert.equal(game.snapshot().phase, "retune");
  game.answer(21);
  game.aim(1);
  game.launch();
  assert.equal(game.snapshot().phase, "aim");
});
test("free flights have a future, selectable contact and work with private storage", () => {
  for (const a of [0, 0.9])
    for (const peak of [0, 0.45, 0.9])
      for (const gap of [0, 0.2, 0.4, 0.6, 0.8]) {
        const values = [peak, a, 0.8, gap];
        const r = generate(() => values.shift()!);
        const q = solve(r);
        const field = q.d < 0 ? q.max : q.field;
        const valid = solve({ ...r, field }).roots.filter((t) => t > 1);
        assert.ok(valid.length && valid.every((t) => Number.isInteger(2 * t) && q.height(t) === field));
      }
  const game = new Flight({
    getItem() {
      return '["3",-1,7]';
    },
    setItem() {
      throw Error("full");
    },
  });
  solveRadar(game);
  game.aim(6);
  game.launch();
  advance(game, 3);
  assert.equal(game.snapshot().saved, false);
  assert.equal(game.snapshot().scores[0], 3);
});
