import { test } from "node:test";
import assert from "node:assert/strict";
import { Academy, boardFor, byModule, lessons, nextLesson, syllabus } from "../../src/features/academy/session";

test("the Simple Math catalogue covers every module and cycles in curriculum order", () => {
  assert.equal(syllabus.length, 28);
  const a = new Academy();
  for (const [offset, index] of syllabus.entries()) {
    const item = lessons[index];
    assert.equal(item.module, offset + 1);
    assert.equal(nextLesson(index), syllabus[(offset + 1) % syllabus.length]);
    assert.ok(item.exercise.lesson && item.talk && item.notes);
    assert.ok(item.options.includes(item.exercise.answer));
    a.select(index);
    for (const x of [item.min, item.start, item.max]) {
      a.move(x);
      assert.equal(a.snapshot().x, x);
      assert.ok(Number.isFinite(item.f(x)));
      assert.equal(boardFor(a.snapshot()).x10, x * 10);
    }
  }
  assert.equal(lessons[byModule(8)].f(3), 0);
  assert.equal(lessons[byModule(12)].f(2), 0);
  assert.equal(lessons[byModule(12)].f(3), 0);
});

test("taking a board snapshot leaves answers, progress and subsequent changes local", () => {
  const a = new Academy(),
    b = new Academy();
  a.select(byModule(12));
  a.move(1.5);
  a.change({ quiz: true, volume: true });
  a.answer(1);
  b.select(byModule(8));
  b.answer(3);
  const snapshot = boardFor(a.snapshot());
  assert.deepEqual(snapshot, { module: 12, x10: 15, quiz: true, volume: true });
  assert.ok(b.copyBoard(snapshot));
  assert.deepEqual(boardFor(b.snapshot()), snapshot);
  assert.equal(b.snapshot().answer, null);
  assert.deepEqual(b.snapshot().passed, [byModule(8)]);
  a.select(byModule(1));
  assert.deepEqual(boardFor(b.snapshot()), snapshot);
  assert.equal(b.copyBoard({ ...snapshot, module: 999 }), false);
  assert.equal(b.copyBoard({ ...snapshot, x10: NaN }), false);
  assert.ok(b.copyBoard({ ...snapshot, module: 3, x10: 16 }));
  assert.equal(b.snapshot().x, 2);
  assert.equal(a.snapshot().lesson, byModule(1));
});
