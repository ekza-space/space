import assert from "node:assert/strict";
import { test } from "node:test";
import { clockText, localClock, moved, remaining } from "../../src/features/academy/chess/clock";

test("blitz switches the active bank and awards only the mover an increment", () => {
  const opening = localClock("3+2", 100);
  const black = moved(opening, 0, 3100, false);
  assert.deepEqual(remaining(black, 1, 8100), [179000, 175000]);
  const final = moved(black, 1, 8100, true);
  assert.deepEqual(remaining(final, 2, 90000), [179000, 177000]);
  assert.deepEqual(opening.ms, [180000, 180000]);
});

test("5+0 has no increment, never goes negative and displays tenths near flag fall", () => {
  const clock = moved(localClock("5+0", 0), 0, 1234, false);
  assert.deepEqual(remaining(clock, 1, 400000), [298766, 0]);
  assert.equal(clockText(298766), "4:59");
  assert.equal(clockText(7251), "7.3");
  assert.equal(clockText(1), "0.1");
});
