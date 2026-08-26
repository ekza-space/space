import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PlayerPose } from "../../src/engine/types";
import {
  advanceMovementPublisher,
  createMovementPublisherState,
  MOVEMENT_BOOTSTRAP_FRAMES,
} from "../../src/features/realtime/movementPublisher";

const pose = (
  position: PlayerPose["position"] = [0, 0, 0],
  rotationY = 0
): PlayerPose => ({ position, rotationY });

describe("movement publisher transition", () => {
  it("emits each of the first 36 pose callbacks without throttling", () => {
    let state = createMovementPublisherState();

    for (let frame = 0; frame < MOVEMENT_BOOTSTRAP_FRAMES; frame += 1) {
      const transition = advanceMovementPublisher(state, {
        pose: pose(),
        socketId: "socket-1",
        now: 1,
        sentAt: 1_000 + frame,
      });

      assert.deepEqual(transition.payload, {
        position: [0, 0, 0],
        rotation: 0,
        seq: frame + 1,
        sentAt: 1_000 + frame,
      });
      state = transition.state;
    }

    const settled = advanceMovementPublisher(state, {
      pose: pose(),
      socketId: "socket-1",
      now: 1_000,
      sentAt: 2_000,
    });

    assert.equal(settled.payload, null);
    assert.equal(settled.state.sequence, MOVEMENT_BOOTSTRAP_FRAMES);
  });

  it("uses a strict movement threshold and a 50ms throttle", () => {
    const state = {
      ...createMovementPublisherState("socket-1"),
      previousPosition: [0, 2, 3] as PlayerPose["position"],
      lastEmitAt: 100,
      bootstrapFrames: MOVEMENT_BOOTSTRAP_FRAMES,
    };

    assert.equal(
      advanceMovementPublisher(state, {
        pose: pose([0.05, 2, 3]),
        socketId: "socket-1",
        now: 150,
        sentAt: 5_000,
      }).payload,
      null
    );
    assert.equal(
      advanceMovementPublisher(state, {
        pose: pose([0.051, 2, 3]),
        socketId: "socket-1",
        now: 149.999,
        sentAt: 5_001,
      }).payload,
      null
    );

    const emitted = advanceMovementPublisher(state, {
      pose: pose([0.051, 2, 3]),
      socketId: "socket-1",
      now: 150,
      sentAt: 5_002,
    });
    assert.deepEqual(emitted.payload, {
      position: [0.051, 2, 3],
      rotation: 0,
      seq: 1,
      sentAt: 5_002,
    });
  });

  it("waits for socket identity and bootstraps after connecting", () => {
    let state = createMovementPublisherState();

    for (let frame = 0; frame < MOVEMENT_BOOTSTRAP_FRAMES; frame += 1) {
      const transition = advanceMovementPublisher(state, {
        pose: pose([10, 20, 30], 1.25),
        now: frame,
        sentAt: frame,
      });
      assert.equal(transition.payload, null);
      state = transition.state;
    }

    const connected = advanceMovementPublisher(state, {
      pose: pose([10, 20, 30], 1.25),
      socketId: "socket-1",
      now: 100,
      sentAt: 9_000,
    });
    assert.deepEqual(connected.payload, {
      position: [10, 20, 30],
      rotation: 1.25,
      seq: 1,
      sentAt: 9_000,
    });
  });

  it("restarts bootstrap and sequence after Socket.IO reconnects", () => {
    const settled = {
      ...createMovementPublisherState("socket-1"),
      previousPosition: [10, 20, 30] as PlayerPose["position"],
      sequence: 42,
      bootstrapFrames: MOVEMENT_BOOTSTRAP_FRAMES,
    };

    const reconnected = advanceMovementPublisher(settled, {
      pose: pose([10, 20, 30], 1.25),
      socketId: "socket-2",
      now: 101,
      sentAt: 9_001,
    });

    assert.deepEqual(reconnected.payload, {
      position: [10, 20, 30],
      rotation: 1.25,
      seq: 1,
      sentAt: 9_001,
    });
    assert.equal(reconnected.state.socketId, "socket-2");
  });

  it("restarts bootstrap when the same socket reclaims tab presence", () => {
    const settled = {
      ...createMovementPublisherState("socket-1", "socket-1:1"),
      previousPosition: [5, 0, 5] as PlayerPose["position"],
      sequence: 8,
      bootstrapFrames: MOVEMENT_BOOTSTRAP_FRAMES,
    };

    const reclaimed = advanceMovementPublisher(settled, {
      pose: pose([5, 0, 5], 0.75),
      socketId: "socket-1",
      sessionId: "socket-1:2",
      now: 102,
      sentAt: 9_002,
    });

    assert.equal(reclaimed.payload?.seq, 1);
    assert.equal(reclaimed.state.sessionId, "socket-1:2");
  });

  it("compares against the last emitted position and increments sequence", () => {
    const state = {
      ...createMovementPublisherState("socket-1"),
      bootstrapFrames: MOVEMENT_BOOTSTRAP_FRAMES,
    };
    const first = advanceMovementPublisher(state, {
      pose: pose([1, 0, 0], 0.5),
      socketId: "socket-1",
      now: 50,
      sentAt: 10_000,
    });
    const belowThreshold = advanceMovementPublisher(first.state, {
      pose: pose([1.04, 0, 0], 0.75),
      socketId: "socket-1",
      now: 100,
      sentAt: 10_050,
    });
    const second = advanceMovementPublisher(belowThreshold.state, {
      pose: pose([1.06, 0, 0], 1),
      socketId: "socket-1",
      now: 100,
      sentAt: 10_051,
    });

    assert.equal(first.payload?.seq, 1);
    assert.equal(belowThreshold.payload, null);
    assert.equal(second.payload?.seq, 2);
    assert.equal(second.payload?.rotation, 1);
    assert.deepEqual(second.state.previousPosition, [1.06, 0, 0]);
  });
});
