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
 * Publisher state intentionally survives socket replacement, matching the
 * refs previously owned by Player. A disconnected socket still consumes the
 * 36 bootstrap callbacks; this preserves the old frame-by-frame behaviour.
 */
export function useRealtimeMovementPublisher(
  socket: RealtimeSocket | null | undefined
): PlayerPoseCallback {
  const publisherState = useRef(createMovementPublisherState());

  return useCallback(
    (pose: PlayerPose) => {
      const transition = advanceMovementPublisher(publisherState.current, {
        pose,
        socketId: socket?.id,
        now: performance.now(),
        sentAt: Date.now(),
      });

      publisherState.current = transition.state;
      if (transition.payload) {
        socket?.emit(REALTIME_EVENTS.move, transition.payload);
      }
    },
    [socket]
  );
}
