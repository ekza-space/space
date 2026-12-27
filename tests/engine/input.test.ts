import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";

import { EMPTY_INPUT_FRAME } from "../../src/engine/types";
import { mergeInputFrames } from "../../src/engine/input/mergeInputFrames";
import { createEngineInputStore } from "../../src/engine/input/store";

describe("engine input", () => {
  it("merges keyboard and virtual actions", () => {
    assert.deepEqual(
      mergeInputFrames(
        { forward: true, jump: false },
        { left: true, jump: true }
      ),
      {
        forward: true,
        backward: false,
        left: true,
        right: false,
        jump: true,
        sprint: false,
      }
    );
  });

  it("keeps running while either Shift is held and releases it with controls", () => {
    assert.equal(mergeInputFrames({ shiftLeft: true }, null).sprint, true);
    assert.equal(mergeInputFrames({ shiftLeft: false, shiftRight: true }, null).sprint, true);
    assert.equal(mergeInputFrames({ shiftRight: true }, null, false).sprint, false);
    assert.equal(mergeInputFrames(null, null).sprint, false);
  });

  it("returns an empty frame when controls are disabled", () => {
    assert.deepEqual(
      mergeInputFrames({ forward: true }, { jump: true }, false),
      EMPTY_INPUT_FRAME
    );
  });

  it("keeps the input store device-neutral and observable", () => {
    const store = createEngineInputStore();
    const listener = mock.fn();
    const unsubscribe = store.subscribe(listener);

    store.patch({ right: true });
    assert.deepEqual(store.get(), { ...EMPTY_INPUT_FRAME, right: true });
    assert.equal(listener.mock.callCount(), 1);

    store.reset();
    assert.deepEqual(store.get(), EMPTY_INPUT_FRAME);
    assert.equal(listener.mock.callCount(), 2);

    unsubscribe();
    store.patch({ jump: true });
    assert.equal(listener.mock.callCount(), 2);
  });
});
