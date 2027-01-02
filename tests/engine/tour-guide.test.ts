import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ids } from "../../src/features/tour/content";
import { choreography } from "../../src/features/tour/guideMotion";

describe("guest tour performances", () => {
  it("opens a direct avatar link on Orbit and rewinds a returning guide first", () => {
    const avatar = (time: number, direct = false) => choreography("identity", time, direct);
    assert.equal(avatar(0, true).scan, 0);
    assert.equal(avatar(0).scan, 1);
    assert.equal(avatar(11, true).scan, 1);
    for (const direct of [true, false]) {
      assert.equal(avatar(1, direct).scan, 0);
      let previous = 0;
      for (let frame = 60; frame <= 204; frame++) {
        const { scan, lift } = avatar(frame / 60, direct);
        assert.ok(scan >= previous && scan <= 1);
        if (scan < 0.99) assert.equal(lift, 0);
        previous = scan;
      }
      assert.equal(previous, 1);
      assert.ok(avatar(3.55, direct).lift > 0.3);
      assert.equal(avatar(4, direct).lift, 0);
    }
  });

  it("gives each stop its own gesture and settles back to Kitten between loops", () => {
    const gestures = new Set<string>();
    for (const stop of ids) {
      const poses = [0.8, 1.5, 2, 4].map((time) => choreography(stop, time));
      gestures.add(JSON.stringify(poses.map(({ left, right, tilt, scan }) => [left, right, tilt, scan])));
      const period = stop === "identity" ? 11 : 8;
      const rest = choreography(stop, period - 0.01);
      assert.equal(rest.scan, 1);
      for (const offset of [
        rest.lift,
        rest.turn,
        rest.left,
        rest.right,
        rest.reach,
        rest.lean,
        rest.tilt,
        rest.beat,
      ]) {
        assert.equal(Math.abs(offset), 0);
      }
      for (const pose of poses) {
        assert.ok(Object.values(pose).every(Number.isFinite));
        if (stop !== "identity") assert.equal(pose.scan, 1);
      }
    }
    assert.equal(gestures.size, ids.length);
  });

  it("winds up, strikes and recovers in the arena, then points through the final portal", () => {
    assert.ok(choreography("omoba", 1.55).swing > 0.9);
    assert.ok(choreography("omoba", 2).swing < -0.9);
    assert.equal(choreography("omoba", 4).swing, 0);
    assert.ok(choreography("space", 2).turn > 1);
  });
});
