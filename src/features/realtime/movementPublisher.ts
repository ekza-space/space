import type { PlayerPose } from "../../engine/types";
import type { MovePayload } from "../../realtime/protocol";

export const MOVEMENT_EMIT_THRESHOLD = 0.05;
export const MOVEMENT_EMIT_INTERVAL_MS = 50;
export const MOVEMENT_BOOTSTRAP_FRAMES = 36;

export type MovementPublisherState = Readonly<{
  socketId?: string;
  sessionId?: string;
  previousPosition: PlayerPose["position"];
  lastEmitAt: number;
  sequence: number;
  bootstrapFrames: number;
}>;

export type MovementPublisherInput = Readonly<{
  pose: PlayerPose;
  socketId?: string;
  /** Changes whenever the same socket reclaims presence after tab handoff. */
  sessionId?: string;
  /** Monotonic clock used only for throttling (normally `performance.now()`). */
  now: number;
  /** Wall clock included in the wire payload (normally `Date.now()`). */
  sentAt: number;
}>;

export type MovementPublisherTransition = Readonly<{
  state: MovementPublisherState;
  payload: MovePayload | null;
}>;

export function createMovementPublisherState(
  socketId?: string,
  sessionId = socketId
): MovementPublisherState {
  return {
    socketId,
    sessionId,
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
  { pose, socketId, sessionId = socketId, now, sentAt }: MovementPublisherInput
): MovementPublisherTransition {
  if (!socketId) {
    return {
      state: current.socketId ? createMovementPublisherState() : current,
      payload: null,
    };
  }

  // Socket.IO assigns a new id after reconnect. Reset bootstrap + sequence so
  // peers immediately receive the current pose instead of seeing us at origin
  // until the player moves again.
  const active =
    current.socketId === socketId && current.sessionId === sessionId
      ? current
      : createMovementPublisherState(socketId, sessionId);
  const bootstrapping = active.bootstrapFrames < MOVEMENT_BOOTSTRAP_FRAMES;
  const bootstrapFrames = bootstrapping
    ? active.bootstrapFrames + 1
    : active.bootstrapFrames;
  const moved = pose.position.some(
    (coordinate, axis) =>
      Math.abs(active.previousPosition[axis] - coordinate) >
      MOVEMENT_EMIT_THRESHOLD
  );
  const throttleElapsed =
    now - active.lastEmitAt >= MOVEMENT_EMIT_INTERVAL_MS;

  if ((!bootstrapping && !throttleElapsed) || (!moved && !bootstrapping)) {
    return {
      state: {
        ...active,
        bootstrapFrames,
      },
      payload: null,
    };
  }

  const position: PlayerPose["position"] = [...pose.position];
  const sequence = active.sequence + 1;

  return {
    state: {
      socketId: active.socketId,
      sessionId: active.sessionId,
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
