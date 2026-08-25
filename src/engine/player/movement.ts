import type { EngineInputFrame, PlayerAnimationState } from "../types";

const TWO_PI = Math.PI * 2;

/** Keep headings in a stable range so interpolation never takes the long turn. */
export function normalizeAngle(angle: number): number {
  return ((angle + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
}

export function hasDirectionalInput(input: EngineInputFrame): boolean {
  return input.forward || input.backward || input.left || input.right;
}

export function animationStateForInput(
  input: EngineInputFrame
): PlayerAnimationState {
  return hasDirectionalInput(input) || input.jump ? "walk" : "idle";
}
