import { test } from "node:test";
import assert from "node:assert/strict";
import { flip, mathRound, memoryRound, patternRound } from "../../src/features/kids/play/round";

test("Kids counting progresses to addition with one correct answer up to ten", () => {
  for (const n of [0, 0.3, 0.5, 0.99999]) {
    const round = mathRound(() => n);
    assert.equal(round.length, 5);
    for (const [i, puzzle] of round.entries()) {
      assert.ok(puzzle.kind === "math");
      assert.equal(puzzle.groups.length, i < 2 ? 1 : 2);
      assert.ok(puzzle.groups.every((group) => group.length > 0 && group.length <= 5));
      assert.equal(puzzle.groups.flat().length, puzzle.answer);
      assert.equal(new Set(puzzle.choices).size, 3);
      assert.ok(puzzle.choices.includes(puzzle.answer));
      assert.ok(puzzle.choices.every((choice) => choice >= 1 && choice <= 10));
    }
  }
});

test("Kids patterns show two repetitions before asking for the next shape", () => {
  for (const n of [0, 0.5, 0.99999]) {
    const puzzles = patternRound(() => n);
    assert.equal(puzzles.length, 5);
    for (const puzzle of puzzles) {
      assert.ok(puzzle.kind === "patterns");
      const { sequence, answer, choices } = puzzle;
      const candidates = [2, 3].filter(
        (period) =>
          sequence.length >= period * 2 && sequence.every((shape, i) => shape === sequence[i % period])
      );
      assert.equal(candidates.length, 1);
      const period = candidates[0];
      assert.equal(answer, sequence[sequence.length % period]);
      assert.equal(new Set(choices).size, 3);
      assert.ok(choices.includes(answer));
    }
  }
});

test("Kids pairs reject duplicate selections, keep misses visible and award each pair once", () => {
  const base = memoryRound(() => 0.25);
  const { deck } = base;
  assert.equal(deck.length, 8);
  assert.equal(new Set(deck).size, 4);
  assert.equal(flip(base, -1), base);
  const a = flip(base, 0);
  assert.equal(flip(a, 0), a);
  const wrong = deck.findIndex((face) => face !== deck[0]);
  const b = flip(a, wrong);
  assert.deepEqual(b.open, [0, wrong]);
  assert.deepEqual(b.found, []);
  let state = b;
  for (const face of new Set(deck)) {
    const first = deck.indexOf(face);
    const second = deck.lastIndexOf(face);
    assert.notEqual(first, second);
    state = flip(state, first);
    assert.deepEqual(state.open, [first]);
    state = flip(state, second);
    assert.ok(state.found.includes(face));
    assert.deepEqual(state.open, []);
    assert.equal(flip(state, first), state);
  }
  assert.equal(state.found.length, 4);
  assert.deepEqual(base.found, []);
});
