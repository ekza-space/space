export type Vector3Tuple = [number, number, number];

/**
 * A single, device-agnostic input snapshot consumed by the engine.
 *
 * Device adapters (keyboard, touch, gamepad) are responsible for producing
 * this shape; movement code should not depend on a particular input device.
 */
export type EngineInputFrame = {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
};

export const EMPTY_INPUT_FRAME: EngineInputFrame = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

export type PlayerPose = {
  position: Vector3Tuple;
  rotationY: number;
};

export type PlayerAnimationState = "idle" | "walk";
