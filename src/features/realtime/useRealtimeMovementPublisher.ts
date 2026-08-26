import { useCallback, useRef } from "react";

import type { PlayerPose } from "../../engine/types";
import {
  REALTIME_EVENTS,
  type RealtimeSocket,
} from "../../realtime/protocol";
import {
  advanceMovementPublisher,
  createMovementPublisherState,
} from "./movementPublisher";

export type PlayerPoseCallback = (pose: PlayerPose) => void;

/**
 * Adapt engine pose callbacks to the realtime movement protocol.
 *
 * Publisher state is reset when Socket.IO assigns a new id so reconnects
 * immediately publish the current pose instead of leaving a remote ghost at
 * the room origin until the player moves.
 */
export function useRealtimeMovementPublisher(
  socket: RealtimeSocket | null | undefined,
  presenceEpoch = 0
): PlayerPoseCallback {
  const publisherState = useRef(createMovementPublisherState());

  return useCallback(
    (pose: PlayerPose) => {
      const transition = advanceMovementPublisher(publisherState.current, {
        pose,
        socketId: socket?.id,
        sessionId: socket?.id ? `${socket.id}:${presenceEpoch}` : undefined,
        now: performance.now(),
        sentAt: Date.now(),
      });

      publisherState.current = transition.state;
      if (transition.payload) {
        socket?.emit(REALTIME_EVENTS.move, transition.payload);
      }
    },
    [presenceEpoch, socket]
  );
}
