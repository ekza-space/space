import test from "node:test";
import assert from "node:assert/strict";
import { advance, lessons, problems, recommended, start, steps } from "../../src/features/kids/math/course";
import { restore } from "../../src/features/kids/math/progress";

test("each of the twelve math lessons has five well-formed puzzles with one valid answer", () => {
  assert.equal(lessons.length, 12);
  for (const lesson of lessons) {
    for (let i = 0; i < 80; i++) {
      const tasks = problems(lesson, i);
      assert.equal(tasks.length, 5);
      assert.deepEqual(tasks, problems(lesson, i));
      const { topic, limit } = lesson;
      if (topic === "subtract") assert.ok(tasks.some((q) => q.answer === 0));
      if (topic === "compare") assert.equal(new Set(tasks.map((q) => q.answer)).size, 3);
      if (topic === "count") assert.equal(new Set(tasks.map((q) => q.answer)).size, 5);
      for (const { left, right, options, answer } of tasks) {
        assert.equal(new Set(options).size, 3);
        assert.equal(options.filter((n) => n === answer).length, 1);
        assert.ok(
          [left, right, ...options].every(
            (n) => typeof n === "string" || (Number.isInteger(n) && n >= 0 && n <= limit)
          )
        );
        assert.equal(
          answer,
          topic === "count"
            ? left
            : topic === "add"
            ? left + right
            : topic === "subtract"
            ? left - right
            : left === right
            ? "="
            : left < right
            ? "<"
            : ">"
        );
      }
    }
  }
});

test("resuming a lesson preserves the questions, place and independent topic progress", () => {
  const a = lessons[0],
    b = lessons[6];
  let p = start(restore(null), a.id, 123);
  p = advance(p, a.id);
  p = start(p, b.id, 456);
  p = advance(advance(p, b.id), b.id);
  const loaded = restore(JSON.parse(JSON.stringify(p)));
  assert.equal(recommended(loaded), b);
  assert.equal(recommended(loaded, 5), a);
  p = start(loaded, a.id, 789);
  assert.equal(recommended(p), a);
  assert.deepEqual(p.rounds[a.id], { step: 1, seed: 123 });
  for (let i = 1; i < steps; i++) p = advance(p, a.id);
  assert.deepEqual(p.mastered, [a.id]);
  assert.equal(recommended(p), b);
  assert.deepEqual(p.rounds[b.id], { step: 2, seed: 456 });
  p = start(p, a.id, 101);
  for (let i = 0; i < steps; i++) p = advance(p, a.id);
  assert.deepEqual(p.mastered, [a.id]);
  assert.equal(p.rounds[a.id], undefined);
  assert.equal(recommended(p, 5), lessons[1]);
});

test("only known lessons and valid checkpoints are restored from storage", () => {
  assert.deepEqual(
    restore({
      mastered: ["foo", "count-5", "count-5"],
      rounds: {
        unknown: { step: 2, seed: 1 },
        "count-5": { step: 5, seed: 23 },
        "subtract-10": { step: -1, seed: 3 },
        "compare-20": { step: 1, seed: 0x100000000 },
        "add-20": { step: 2, seed: 1, other: "bad" },
      },
    }),
    { mastered: ["count-5"], rounds: { "add-20": { step: 2, seed: 1 } } }
  );
  assert.deepEqual(restore({ mastered: "foo", rounds: [false] }), { mastered: [], rounds: {} });
});
