import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ids } from "../../src/features/tour/content";
import { choreography } from "../../src/features/tour/guideMotion";

describe("guest tour performances", () => {
  it("keeps Orbit on Welcome and reveals Kitten only once at the avatar stop", () => {
    let previous = 0;
    for (let frame = 0; frame <= 60 * 25; frame++) {
      const t = frame / 60;
      assert.equal(choreography("welcome", t).scan, 0);
      const { scan, lift } = choreography("identity", t);
      if (t <= 0.8) assert.equal(scan, 0);
      if (t >= 2.4) assert.equal(scan, 1);
      assert.ok(scan >= previous && scan <= 1);
      if (scan < 1 || t >= 3.1) assert.equal(lift, 0);
      previous = scan;
    }
    assert.ok(choreography("identity", 2.75).lift > 0.3);
    assert.ok(choreography("welcome", 1.5).lean > 0);
  });

  it("keeps Kitten on the return from a later stop until Welcome", () => {
    for (const stop of ids.slice(1)) {
      for (const t of [0, 0.55, 1.75, 2.75, 11]) {
        const pose = choreography(stop, t, true);
        assert.equal(pose.scan, 1);
        assert.equal(pose.lift, 0);
      }
    }
    assert.equal(choreography("welcome", 0, true).scan, 0);
  });

  it("gives each stop its own gesture and settles between performances", () => {
    const gestures = new Set<string>();
    for (const stop of ids) {
      const poses = [0.8, 1.5, 2, 4].map((time) => choreography(stop, time));
      gestures.add(JSON.stringify(poses.map(({ left, right, tilt, scan }) => [left, right, tilt, scan])));
      const rest = choreography(stop, 7.99);
      assert.equal(rest.scan, stop === "welcome" ? 0 : 1);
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
        if (stop !== "identity") assert.equal(pose.scan, rest.scan);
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
