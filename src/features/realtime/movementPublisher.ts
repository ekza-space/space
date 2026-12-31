import type { PlayerPose } from "../../engine/types";
import type { MovePayload } from "../../realtime/protocol";

export const MOVEMENT_EMIT_THRESHOLD = 0.05;
export const MOVEMENT_EMIT_INTERVAL_MS = 50;
const ROTATION_EPSILON = 1e-5;
const FULL_TURN = 2 * Math.PI;

export type MovementPublisherState = Readonly<{
  socketId?: string;
  sessionId?: string;
  previousPosition: PlayerPose["position"];
  lastEmitAt: number;
  sequence: number;
  previousRotation: number;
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
    previousRotation: 0,
  };
}

/**
 * The caller only publishes after "presence ready". The server stores the last
 * pose for future joins, so a stationary guest needs no periodic rebroadcast.
 * Keep movement and turns on the same 20 Hz budget (server refill: 25/s).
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

  // Reconnects and tab handoffs both require an immediate pose, even at origin.
  const active =
    current.socketId === socketId && current.sessionId === sessionId
      ? current
      : createMovementPublisherState(socketId, sessionId);

  if (active.sequence > 0) {
    if (now - active.lastEmitAt < MOVEMENT_EMIT_INTERVAL_MS) {
      return { state: active, payload: null };
    }
    // A turn can finish after movement stops. Compare with the last transmitted
    // heading and treat equivalent +/- pi rotations as the same pose.
    const angle = Math.abs(pose.rotationY - active.previousRotation) % FULL_TURN;
    const turned = Math.min(angle, FULL_TURN - angle) > ROTATION_EPSILON;
    const moved = pose.position.some(
      (coordinate, axis) =>
        Math.abs(active.previousPosition[axis] - coordinate) > MOVEMENT_EMIT_THRESHOLD
    );
    if (!turned && !moved) return { state: active, payload: null };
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
      previousRotation: pose.rotationY,
    },
    payload: {
      position,
      rotation: pose.rotationY,
      ...(pose.sprint ? { sprint: true } : {}),
      seq: sequence,
      sentAt,
    },
  };
}
