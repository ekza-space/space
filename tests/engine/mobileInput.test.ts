import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createEngineInputStore } from "../../src/engine/input/store";
import { EMPTY_INPUT_FRAME } from "../../src/engine/types";
import { createMobileInput } from "../../src/utils/mobileInput";

const fixture = () => {
  const store = createEngineInputStore();
  const captured = new Set<number>();
  const timers = new Map<number, () => void>();
  let timerId = 0;
  const pad = {
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
    getBoundingClientRect: () => ({ left: 40, top: 10, width: 100, height: 100 }) as DOMRect,
  };
  const input = createMobileInput(store, () => {}, {
    setTimeout: (fn, ms) => {
      assert.equal(ms, 160);
      timers.set(timerId, fn);
      return timerId++;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  return { store, captured, timers, pad, input };
};

const forward = { pointerId: 0, clientX: 90, clientY: 20 };
const right = { pointerId: 1, clientX: 130, clientY: 60 };

describe("mobile gameplay input", () => {
  it("ignores a second finger until the owner releases the stick", () => {
    const { store, captured, pad, input } = fixture();
    input.down(forward, pad);
    input.down(right, pad);
    input.move(right);
    input.up(right);
    assert.deepEqual([...captured], [0]);
    assert.deepEqual(store.get(), { ...EMPTY_INPUT_FRAME, forward: true });
    input.up(forward);
    input.down(right, pad);
    input.up(forward);
    assert.deepEqual([...captured], [1]);
    assert.deepEqual(store.get(), { ...EMPTY_INPUT_FRAME, right: true });
  });

  it("keeps jump independent of normal stick release", () => {
    const { store, timers, pad, input } = fixture();
    input.down(forward, pad);
    input.jump();
    input.jump();
    assert.deepEqual([...timers.keys()], [1]);
    input.up(forward);
    assert.deepEqual(store.get(), { ...EMPTY_INPUT_FRAME, jump: true });
    timers.get(1)!();
    assert.deepEqual(store.get(), EMPTY_INPUT_FRAME);
  });

  it("drops capture, movement and delayed jump on reset and ignores stale events", () => {
    const { store, captured, timers, pad, input } = fixture();
    input.down(forward, pad);
    input.jump();
    input.reset();
    input.reset();
    input.move(forward);
    input.up(forward);
    assert.equal(captured.size, 0);
    assert.equal(timers.size, 0);
    assert.deepEqual(store.get(), EMPTY_INPUT_FRAME);
  });

  it("ignores a pointer that disappeared before capture and handles lost capture", () => {
    const { store, captured, pad, input } = fixture();
    input.down(forward, { ...pad, setPointerCapture() { throw new Error("inactive"); } });
    assert.deepEqual(store.get(), EMPTY_INPUT_FRAME);
    input.down(right, pad);
    captured.clear();
    input.up(right);
    input.move(right);
    assert.deepEqual(store.get(), EMPTY_INPUT_FRAME);
  });
});
