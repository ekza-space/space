import {
  EMPTY_INPUT_FRAME,
  type EngineInputFrame,
} from "../types";

export type EngineInputSource<T = EngineInputFrame> =
  | Partial<T>
  | null
  | undefined;

/**
 * Combines independent input devices into the frame consumed by movement.
 * An action is active when any source reports it active.
 */
export function mergeInputFrames(
  keyboard: EngineInputSource<EngineInputFrame & { shiftLeft: boolean; shiftRight: boolean }>,
  virtual: EngineInputSource,
  enabled = true
): EngineInputFrame {
  if (!enabled) return EMPTY_INPUT_FRAME;

  return {
    forward: Boolean(keyboard?.forward || virtual?.forward),
    backward: Boolean(keyboard?.backward || virtual?.backward),
    left: Boolean(keyboard?.left || virtual?.left),
    right: Boolean(keyboard?.right || virtual?.right),
    sprint: Boolean(keyboard?.shiftLeft || keyboard?.shiftRight || keyboard?.sprint || virtual?.sprint),
    jump: Boolean(keyboard?.jump || virtual?.jump),
  };
}
