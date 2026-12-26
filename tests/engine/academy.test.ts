import { test } from "node:test";
import assert from "node:assert/strict";
import { Academy, academyRoom, lessons, reading } from "../../src/features/academy/session";
import { PIANO_KEYS, PIANO_KEYBOARD } from "../../src/features/academy/piano/keyboard";
import { Practice, pieces, unpack } from "../../src/features/academy/piano/practice";
import { decodePacket } from "../../src/features/academy/piano/midi";

test("academy accepts only the Space 1 lecture, piano, puzzles and club routes", () => {
  assert.equal(academyRoom("1", "#academy"), "math");
  assert.equal(academyRoom("1", "#piano"), "piano");
  assert.equal(academyRoom("1", "#chess"), "chess");
  assert.equal(academyRoom("1", "#club"), "chess");
  assert.equal(academyRoom("2", "#club"), null);
  assert.equal(academyRoom("1", "#clubhouse"), null);
  assert.equal(academyRoom("2", "#chess"), null);
  assert.equal(academyRoom("2", "#academy"), null);
  assert.equal(academyRoom("1", "#piano-any"), null);
  assert.equal(academyRoom(undefined, "#piano"), null);
});

test("Simple Math exercises use source answers and graph bounds", () => {
  const s = new Academy();
  s.move(-3);
  assert.equal(s.snapshot().x, -2);
  assert.equal(lessons[0].slope(-2), -4);
  assert.equal(reading(0, 0), "f′(0) = 0");
  assert.equal(lessons[1].slope(-1), 0);
  assert.equal(reading(2, 1), "S = 0");
  assert.equal(reading(2, 3), "S = 8");
  for (const [i, n] of [7, -1, 8].entries()) {
    s.select(i);
    assert.ok(lessons[i].options.includes(n));
    s.answer(n + 1);
    assert.equal(s.snapshot().passed.length, i);
    s.answer(n);
    s.answer(n);
    assert.equal(s.snapshot().passed.length, i + 1);
  }
  s.move(9);
  assert.equal(s.snapshot().x, 4);
});

test("all Bach inventions complete with the written notes for either or both hands", () => {
  assert.equal(pieces.length, 15);
  const p = new Practice();
  let total = 0;
  for (const [id, piece] of pieces.entries()) {
    assert.equal(piece.bwv, 772 + id);
    assert.ok(piece.credit && piece.license && piece.url);
    for (const hand of ["both", "left", "right"] as const) {
      p.choose(id, hand);
      for (const [index, row] of piece.rows.entries()) {
        const notes = unpack(row, hand);
        if (!notes.length) continue;
        if (hand === "both") total++;
        assert.equal(p.snapshot().index, index);
        assert.equal(p.bar, Math.floor(row[0] / piece.bar));
        assert.ok(!p.snapshot().done);
        for (const n of notes) {
          assert.ok(n.duration > 0 && n.midi >= 21 && n.midi <= 108);
          p.press(n.midi, "test");
          p.release("test");
        }
      }
      assert.equal(p.snapshot().done, true);
    }
  }
  assert.equal(total, 5721);
});
test("BLE running status, real-time clock, truncated events and note-off at zero velocity", () => {
  const p = new Practice(),
    all: number[][] = [];
  const pass = (data: Uint8Array, id: string) => {
    all.push([...data]);
    p.message(data, id);
  };
  decodePacket(Uint8Array.from([128, 129, 145, 60, 99, 130, 62, 72, 131, 248, 132, 64]), pass);
  assert.deepEqual(all, [
    [145, 60, 99],
    [145, 62, 72],
  ]);
  assert.equal(p.snapshot().index, 2);
  assert.equal(p.snapshot().active.length, 2);
  decodePacket(Uint8Array.from([128, 129, 145, 60, 0, 131, 129, 62, 45]), pass);
  assert.equal(p.snapshot().active.length, 0);
  p.message(Uint8Array.from([144, 32, 1]), "usb");
  assert.ok(p.snapshot().wrong);
  assert.equal(p.snapshot().index, 2);
  p.message(Uint8Array.from([176, 123, 0]), "usb");
  assert.equal(p.snapshot().active.length, 0);
});
test("88 ordered keys, distinct input sources and chord completion", () => {
  assert.deepEqual(PIANO_KEYS.filter((k) => k.white).length, 52);
  assert.equal(PIANO_KEYS.length, 88);
  assert.equal(PIANO_KEYBOARD.KeyQ, 60);
  PIANO_KEYS.forEach(({ midi, x }, i) => {
    assert.equal(midi, 21 + i);
    if (i > 0) assert.ok(x > PIANO_KEYS[i - 1].x);
  });
  const p = new Practice();
  p.jump(p.count - 1);
  const first = p.snapshot();
  assert.ok(first.needed.length > 1);
  p.press(first.needed[0], "mouse");
  p.press(first.needed[0], "keyboard");
  p.release("keyboard");
  assert.equal(p.snapshot().active.length, 1);
  assert.equal(p.snapshot().index, first.index);
  for (const midi of first.needed.slice(1)) p.press(midi, "physical:" + midi);
  assert.ok(p.snapshot().done);
  p.choose(4);
  assert.deepEqual(p.snapshot().active, []);
  p.mode();
  p.press(60, "mouse");
  assert.equal(p.snapshot().index, 0);
});
