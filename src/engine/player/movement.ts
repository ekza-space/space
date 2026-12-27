import type { EngineInputFrame, PlayerAnimationState } from "../types";

export const SPRINT_MULTIPLIER = 1.65;

const TWO_PI = Math.PI * 2;

/** Keep headings in a stable range so interpolation never takes the long turn. */
export function normalizeAngle(angle: number): number {
  return ((angle + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
}

export function hasDirectionalInput(input: EngineInputFrame): boolean {
  return input.forward !== input.backward || input.left !== input.right;
}

export function animationStateForInput(
  input: EngineInputFrame
): PlayerAnimationState {
  if (hasDirectionalInput(input)) return input.sprint ? "run" : "walk";
  return input.jump ? "walk" : "idle";
}
