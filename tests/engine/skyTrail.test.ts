import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BLANK, center, cellAt, draftKey, FINISH, GAP, LAYOUTS, paint, readTrail, START, STARTER, starsOn, tileAt, trailCode,
  type Tool, WIDTH, DEPTH,
} from "../../src/features/sky-trail/model";
import { TrailSession } from "../../src/features/sky-trail/session";

test("a bounded trail round-trips every material, decoration and height", () => {
  assert.equal(STARTER.length, WIDTH * DEPTH);
  assert.equal(tileAt(STARTER, GAP), null);
  assert.equal(starsOn(STARTER).length, 3);
  assert.equal(paint(STARTER, START, "erase"), STARTER);
  assert.equal(paint(STARTER, FINISH, "pine"), STARTER);
  for (let i = 0; i < WIDTH * DEPTH; i++) {
    const [x, , z] = center(i);
    assert.equal(cellAt(x, z), i);
  }
  assert.equal(cellAt(14, 0), -1);
  for (const base of ["grass", "path", "ice"] as const) {
    for (const item of ["none", "pine", "bloom", "crystal", "star"] as const) {
      let b = paint(BLANK, 0, base);
      if (item !== "none") b = paint(b, 0, item);
      for (let height = 0; height <= 2; height++) {
        assert.deepEqual(tileAt(b, 0), { surface: base, item, height });
        assert.equal(readTrail("https://space.ekza.io/space/1#trail=" + trailCode(b)), b);
        b = paint(b, 0, "raise");
      }
    }
  }
  for (const input of ["", "sky2-" + BLANK, trailCode(BLANK + "_"), trailCode("_".repeat(63)),
    trailCode("!" + BLANK.slice(1)), "https://example.com/model.glb", "X".repeat(2000)]) {
    assert.equal(readTrail(input), null);
  }
});

test("all example routes fit the share format and connect the start, every star and the ring", () => {
  for (const { board, name } of LAYOUTS) {
    assert.equal(readTrail(trailCode(board)), board, name);
    if (board === BLANK) continue;
    const route = board === STARTER ? paint(board, GAP, "path") : board;
    const seen = new Set([START]);
    for (const i of seen) {
      for (const next of [i-1, i+1, i-WIDTH, i+WIDTH]) {
        if (Math.abs(next % WIDTH - i % WIDTH) > 1) continue;
        if (tileAt(route, next)) seen.add(next);
      }
    }
    for (const goal of [FINISH, ...starsOn(route)]) assert.ok(seen.has(goal), name + " tile " + goal);
  }
});

test("drag, undo, redo, save, preview and remix stay separate from owner edits and other spaces", t => {
  const entries = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (k: string) => entries.get(k), setItem: (k: string, v: string) => entries.set(k, v),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, "localStorage"); });
  const s = new TrailSession("1");
  s.tool("raise");
  s.begin(7); s.extend(10); s.extend(8); s.end();
  for (const i of [7,8,9,10]) assert.equal(tileAt(s.snapshot().board, i)?.height, 1);
  const draft = s.snapshot().board;
  s.undo();
  assert.equal(s.snapshot().board, STARTER);
  s.redo();
  assert.equal(s.snapshot().board, draft);
  assert.equal(new TrailSession("1").snapshot().board, draft);
  assert.equal(new TrailSession("2").snapshot().board, STARTER);
  assert.equal(s.preview("invalid"), false);
  assert.equal(s.preview(trailCode(BLANK)), true);
  s.begin(GAP); s.end(); s.undo();
  assert.equal(s.snapshot().board, BLANK);
  assert.deepEqual([...entries], [[draftKey("1"), trailCode(draft)]]);
  s.replace(BLANK);
  s.undo();
  assert.equal(s.snapshot().board, draft);
  s.tool("pine"); s.begin(GAP); s.end();
  assert.equal(s.snapshot().canRedo, false);
  for (const tool of ["erase", "erase"] as Tool[]) { s.tool(tool); s.begin(GAP); s.end(); }
  assert.equal(tileAt(s.snapshot().board, GAP), null);
});

test("blocked storage stays playable, star contacts require height and the goal requires all stars", () => {
  const s = new TrailSession("1");
  s.begin(GAP); s.end();
  assert.equal(s.snapshot().save, "failed");
  s.play();
  const step = (i: number, t: number, y = 1.25) => {
    const [x, , z] = center(i);
    s.visit([x, y, z], t);
  };
  const stars = starsOn(s.snapshot().board);
  step(START, 0);
  step(FINISH, 10);
  assert.equal(s.snapshot().missing, true);
  step(stars[0], 15, -2);
  assert.deepEqual(s.snapshot().collected, []);
  for (const star of stars) { step(star, 20); step(star, 21); }
  assert.equal(s.snapshot().collected.length, 3);
  step(FINISH, 100);
  assert.equal(s.snapshot().mode, "won");
  assert.equal(s.snapshot().elapsed, 90);
  s.play();
  assert.deepEqual(s.snapshot().collected, []);
});
