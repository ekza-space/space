import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { EngineInputFrame } from "../../src/engine/types";
import {
  animationStateForInput,
  hasDirectionalInput,
  normalizeAngle,
} from "../../src/engine/player/movement";

const input = (
  patch: Partial<EngineInputFrame> = {}
): EngineInputFrame => ({
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
  sprint: false,
  ...patch,
});

describe("player movement", () => {
  it("normalizes headings to [-pi, pi)", () => {
    assert.equal(normalizeAngle(0), 0);
    assert.ok(Math.abs(normalizeAngle(Math.PI) + Math.PI) < 1e-10);
    assert.ok(Math.abs(normalizeAngle(-Math.PI * 3) + Math.PI) < 1e-10);
  });

  it("distinguishes directional movement from jumping", () => {
    assert.equal(hasDirectionalInput(input({ forward: true })), true);
    assert.equal(hasDirectionalInput(input({ jump: true })), false);
  });

  it("runs only during net directional movement", () => {
    assert.equal(animationStateForInput(input({ sprint: true })), "idle");
    assert.equal(animationStateForInput(input({ sprint: true, jump: true })), "walk");
    assert.equal(animationStateForInput(input({ sprint: true, forward: true, backward: true })), "idle");
    assert.equal(animationStateForInput(input({ sprint: true, forward: true, right: true })), "run");
    assert.equal(animationStateForInput(input({ sprint: true, backward: true })), "run");
  });

  it("selects the same walk animation for movement and jump", () => {
    assert.equal(animationStateForInput(input()), "idle");
    assert.equal(animationStateForInput(input({ left: true })), "walk");
    assert.equal(animationStateForInput(input({ jump: true })), "walk");
  });
});
