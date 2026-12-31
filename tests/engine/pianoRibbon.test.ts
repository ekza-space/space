import { test } from "node:test";
import assert from "node:assert/strict";
import { Practice, unpack, type Piece } from "../../src/features/academy/piano/practice";
import { applyLink, lookup } from "../../src/features/academy/piano/catalog";
import catalog from "../../public/vibe/v1/catalog.json";
import practice from "../../public/vibe/v1/practice.json";

test("the public Vibe index only exposes scores for the original school and technique lessons", () => {
  assert.equal(catalog.sha, practice.sha);
  assert.equal(new Set(catalog.items.map((x) => x.id)).size, catalog.items.length);
  const local = catalog.items.filter((item) => item.group !== "vibe" && item.group !== "bach");
  assert.deepEqual(Object.keys(practice.lessons).sort(), local.map((x) => x.id).sort());
  assert.ok(local.every((item) => item.free));
  assert.equal(lookup("unknown"), undefined);
  assert.equal(lookup("bach-invention-01"), 0);
  assert.equal(lookup("bach-invention-15"), 14);
  for (const [id, piece] of Object.entries(practice.lessons)) {
    assert.ok(["CC0 1.0", "Public Domain"].includes(piece.license));
    assert.ok(piece.bar > 0 && piece.length > 0 && piece.rows.length > 0);
    let last = -1;
    for (const row of piece.rows) {
      assert.ok(row[0] > last && row[0] < piece.length && row.length % 2 === 1, id);
      for (const note of unpack(row)) assert.ok(note.midi >= 21 && note.midi <= 108 && note.duration > 0, id);
      last = row[0];
    }
  }
});

test("marked bars loop by hand and wait for every note of a chord", () => {
  const p = new Practice();
  p.jump(1);
  p.markIn();
  p.jump(3);
  p.markOut();
  for (const hand of ["left", "right", "both"] as const) {
    p.hands(hand);
    assert.deepEqual(p.snapshot().loop, { start: 1, end: 3 });
    assert.equal(p.bar, 1);
    const start = p.snapshot().index;
    for (let i = 0; i < 500 && p.snapshot().cycles === 0; i++) {
      assert.ok(p.bar >= 1 && p.bar <= 3);
      const { needed, index } = p.snapshot();
      assert.ok(needed.length);
      assert.deepEqual(
        needed,
        unpack(p.piece.rows[index], hand).map((n) => n.midi),
      );
      p.press(21, "wrong");
      p.release("wrong");
      assert.deepEqual(p.snapshot().needed, needed);
      for (const midi of new Set(needed)) {
        p.press(midi, "test");
        p.release("test");
      }
    }
    assert.equal(p.snapshot().cycles, 1);
    assert.equal(p.snapshot().index, start);
    assert.equal(p.snapshot().done, false);
  }
  p.jump(4);
  assert.equal(p.snapshot().loop, undefined);
  p.choose(1);
  assert.equal(p.snapshot().mark, undefined);
});

test("a shared practice link opens a private silent loop with one-based boundaries", () => {
  const p = new Practice();
  applyLink(p, 0, new URLSearchParams("loopBars=3-5&loopHands=left&tempo=0.6"));
  const state = p.snapshot();
  assert.equal(state.hand, "left");
  assert.equal(state.tempo, 0.6);
  assert.deepEqual(state.loop, { start: 2, end: 4 });
  assert.equal(state.demo, false);
  assert.equal(state.ribbon, true);
  p.repeat(2, 2);
  assert.deepEqual(p.snapshot().loop, { start: 2, end: 2 });
  p.clearLoop();
  assert.equal(p.snapshot().mark, undefined);
  const score: Piece = {
    ...practice.lessons["school-0-first-left"],
    title: "Test",
    url: "",
    credit: "Vibe Piano",
  };
  p.choose(score, "right");
  assert.equal(p.available("right"), false);
  assert.equal(p.snapshot().hand, "left");
  assert.equal(p.snapshot().done, false);
  p.repeat(0, 999);
  assert.equal(p.snapshot().loop, undefined);
});
