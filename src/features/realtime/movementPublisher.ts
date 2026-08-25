import type { PlayerPose } from "../../engine/types";
import type { MovePayload } from "../../realtime/protocol";

export const MOVEMENT_EMIT_THRESHOLD = 0.05;
export const MOVEMENT_EMIT_INTERVAL_MS = 50;
export const MOVEMENT_BOOTSTRAP_FRAMES = 36;

export type MovementPublisherState = Readonly<{
  previousPosition: PlayerPose["position"];
  lastEmitAt: number;
  sequence: number;
  bootstrapFrames: number;
}>;

export type MovementPublisherInput = Readonly<{
  pose: PlayerPose;
  socketId?: string;
  /** Monotonic clock used only for throttling (normally `performance.now()`). */
  now: number;
  /** Wall clock included in the wire payload (normally `Date.now()`). */
  sentAt: number;
}>;

export type MovementPublisherTransition = Readonly<{
  state: MovementPublisherState;
  payload: MovePayload | null;
}>;

export function createMovementPublisherState(): MovementPublisherState {
  return {
    previousPosition: [0, 0, 0],
    lastEmitAt: 0,
    sequence: 0,
    bootstrapFrames: 0,
  };
}

/**
 * Advance the movement publisher by one engine pose callback.
 *
 * Both clocks and socket identity are inputs so this transition stays pure and
 * deterministic. Its defaults deliberately mirror the original Player loop:
 * the first 36 callbacks bypass throttling, while regular movement is emitted
 * only after an axis changes by more than 0.05 and at least 50ms have elapsed.
 */
export function advanceMovementPublisher(
  current: MovementPublisherState,
  { pose, socketId, now, sentAt }: MovementPublisherInput
): MovementPublisherTransition {
  const bootstrapping = current.bootstrapFrames < MOVEMENT_BOOTSTRAP_FRAMES;
  const bootstrapFrames = bootstrapping
    ? current.bootstrapFrames + 1
    : current.bootstrapFrames;
  const moved = pose.position.some(
    (coordinate, axis) =>
      Math.abs(current.previousPosition[axis] - coordinate) >
      MOVEMENT_EMIT_THRESHOLD
  );
  const throttleElapsed =
    now - current.lastEmitAt >= MOVEMENT_EMIT_INTERVAL_MS;

  if (
    !socketId ||
    (!bootstrapping && !throttleElapsed) ||
    (!moved && !bootstrapping)
  ) {
    return {
      state: {
        ...current,
        bootstrapFrames,
      },
      payload: null,
    };
  }

  const position: PlayerPose["position"] = [...pose.position];
  const sequence = current.sequence + 1;

  return {
    state: {
      previousPosition: position,
      lastEmitAt: now,
      sequence,
      bootstrapFrames,
    },
    payload: {
      position,
      rotation: pose.rotationY,
      seq: sequence,
      sentAt,
    },
  };
}
