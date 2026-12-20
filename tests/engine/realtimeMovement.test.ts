import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PlayerPose } from "../../src/engine/types";
import {
  advanceMovementPublisher,
  createMovementPublisherState,
  MOVEMENT_EMIT_INTERVAL_MS,
  type MovementPublisherState,
} from "../../src/features/realtime/movementPublisher";

function tick(
  state: MovementPublisherState,
  now: number,
  position: PlayerPose["position"] = [0, 0, 0],
  rotationY = 0,
  socketId = "socket-1",
  sessionId = socketId
) {
  return advanceMovementPublisher(state, {
    pose: { position, rotationY },
    socketId, sessionId, now, sentAt: 1_000 + now,
  });
}

describe("movement publisher transition", () => {
  it("sends an immediate first pose even at the origin, then stays silent while idle", () => {
    for (const fps of [30, 60, 120]) {
      const first = tick(createMovementPublisherState(), 0);
      assert.deepEqual(first.payload, {
        position: [0, 0, 0], rotation: 0, seq: 1, sentAt: 1_000,
      });
      for (let frame = 1; frame <= fps * 60; frame++) {
        const idle = tick(first.state, frame * 1000 / fps);
        assert.equal(idle.payload, null);
        assert.equal(idle.state, first.state);
      }
    }
  });

  it("limits movement and turns together to 20 packets per second from the first frame", () => {
    let state = createMovementPublisherState("socket-1");
    const times: number[] = [];
    for (let now = 0; now < 1000; now++) {
      const next = tick(state, now, [now, 2, 3], now / 1000);
      state = next.state;
      if (next.payload) times.push(now);
    }
    assert.equal(times.length, 20);
    assert.equal(state.sequence, 20);
    assert.deepEqual(times, Array.from({ length: 20 }, (_, i) => i * MOVEMENT_EMIT_INTERVAL_MS));
  });

  it("accumulates displacement from the last sent position and respects the strict threshold", () => {
    const first = tick(createMovementPublisherState(), 100, [0, 2, 3]);
    const early = tick(first.state, 149.999, [0.08, 2, 3]);
    assert.equal(early.payload, null);
    const small = tick(early.state, 150, [0.05, 2, 3]);
    assert.equal(small.payload, null);
    const next = tick(small.state, 151, [0.051, 2, 3]);
    assert.deepEqual(next.payload, {
      position: [0.051, 2, 3], rotation: 0, seq: 2, sentAt: 1_151,
    });
  });

  it("sends the final heading after stopping without resending the same pose", () => {
    const atRest: PlayerPose["position"] = [1, 0, 0];
    const first = tick(createMovementPublisherState(), 0, atRest, 0.5);
    const turning = tick(first.state, 25, atRest, 0.8);
    assert.equal(turning.payload, null);
    const stopped = tick(turning.state, 50, atRest, 1.25);
    assert.deepEqual(stopped.payload, {
      position: atRest, rotation: 1.25, seq: 2, sentAt: 1_050,
    });
    const final = tick(stopped.state, 100, atRest, 1.251);
    assert.equal(final.payload?.rotation, 1.251);
    assert.equal(tick(final.state, 500, atRest, 1.251).payload, null);
  });

  it("treats equivalent headings across the angle wrap as idle", () => {
    const first = tick(createMovementPublisherState(), 0, [0, 0, 0], Math.PI);
    const wrapped = tick(first.state, 100, [0, 0, 0], -Math.PI + 1e-7);
    assert.equal(wrapped.payload, null);
    const turned = tick(wrapped.state, 150, [0, 0, 0], -Math.PI + 0.1);
    assert.equal(turned.payload?.seq, 2);
  });

  it("does not queue offline poses and publishes the current pose once on reconnect", () => {
    const first = tick(createMovementPublisherState(), 0);
    const offline = advanceMovementPublisher(first.state, {
      pose: { position: [1, 2, 3], rotationY: 0.5 }, now: 1, sentAt: 1_001,
    });
    assert.equal(offline.payload, null);
    assert.equal(offline.state.socketId, undefined);
    const online = tick(offline.state, 2, [10, 20, 30], 1.25, "socket-2");
    assert.deepEqual(online.payload, {
      position: [10, 20, 30], rotation: 1.25, seq: 1, sentAt: 1_002,
    });
    const reconnected = tick(online.state, 3, [10, 20, 30], 1.25, "socket-3");
    assert.equal(reconnected.payload?.seq, 1);
    assert.equal(reconnected.state.socketId, "socket-3");
  });

  it("publishes the stationary pose immediately upon a new presence epoch on the same socket", () => {
    const atRest: PlayerPose["position"] = [5, 0, 5];
    const first = tick(createMovementPublisherState(), 10, atRest, 0.75, "s", "s:1");
    const reclaimed = tick(first.state, 11, atRest, 0.75, "s", "s:2");
    assert.deepEqual(reclaimed.payload, {
      position: atRest, rotation: 0.75, seq: 1, sentAt: 1_011,
    });
    assert.equal(reclaimed.state.sessionId, "s:2");
    assert.equal(tick(reclaimed.state, 500, atRest, 0.75, "s", "s:2").payload, null);
  });
});
