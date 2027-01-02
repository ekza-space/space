import test from "node:test";
import assert from "node:assert/strict";
import { readProgress, makeEcho, longEnough } from "../index.js";

test("isolated courses resume from completed steps and never trust stars", () => {
  const zero = { version: 1, stars: 0, steps: [0, 0, 0] };
  assert.deepEqual(readProgress(), zero);
  assert.deepEqual(readProgress({ version: 2, stars: 3, steps: [3, 3, 3] }), zero);
  assert.deepEqual(readProgress({ version: 1, stars: 3, steps: [3, 1, 0] }),
    { version: 1, stars: 1, steps: [3, 1, 0] });
  assert.equal(readProgress({ version: 1, steps: [3, 3, 3] }).stars, 3);
  assert.deepEqual(readProgress({ version: 1, steps: [3.1, -3, "3"] }), zero);
});

test("ear drills stay on the first three white keys, with no adjacent repeats", () => {
  for (const n of [0, .35, .68, .99]) {
    for (const round of [0, 1, 2]) {
      const exercise = makeEcho(round, () => n);
      assert.equal(exercise.length, round === 0 ? 2 : 3);
      exercise.forEach((key, i) => {
        assert.ok([0, 2, 4].includes(key));
        assert.notEqual(key, exercise[i - 1]);
      });
    }
  }
});

test("the duration drill waits for one, then two beats and allows extra time", () => {
  assert.equal(longEnough(0, 50), false);
  assert.equal(longEnough(0, 720), true);
  assert.equal(longEnough(1, 1439), false);
  assert.equal(longEnough(1, 1440), true);
  assert.equal(longEnough(2, 730), true);
  assert.equal(longEnough(1, 6500), true);
});
