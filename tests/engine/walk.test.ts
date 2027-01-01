import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { spawnWalk, stepWalk, turnWalk, type WalkPose } from "../../src/features/tour/walkMotion";

const span = 11;
const stops = 9;
function assertOnDeck(pose: WalkPose, index: number) {
  assert.ok(index >= 0 && index < stops);
  const onPad = Math.hypot(pose.x - index * span, pose.z) < 2.25;
  const onBridge = Math.abs(pose.z) < 0.82 && pose.x >= 0 && pose.x <= span * (stops - 1);
  assert.ok(onPad || onBridge);
}

describe("tour walk", () => {
  for (const portrait of [true, false]) {
    it("walks the route in both directions from the " + (portrait ? "mobile" : "desktop") + " view", () => {
      const pose = spawnWalk(0, span, portrait);
      assertOnDeck(pose, 0);
      for (const dir of [1, -1]) {
        const visited = new Set<number>();
        for (let i = 0; i < 1950; i++) {
          const index = stepWalk(pose, dir, 0, false, 1 / 60, span, stops);
          visited.add(index);
          assert.ok(Math.abs(pose.z - 0.31) < 1e-10);
          assertOnDeck(pose, index);
        }
        const order = Array.from({ length: stops }, (_, i) => (dir === 1 ? i : stops - 1 - i));
        assert.deepEqual([...visited], order);
      }
    });
  }
  it("hands over the initial view without snapping on the first turn", () => {
    const pose = spawnWalk(0, span, false);
    const start = pose.yaw + (pose.glance ?? 0);
    turnWalk(pose, 0, 0.2);
    assert.equal(pose.yaw + (pose.glance ?? 0), start);
    turnWalk(pose, 0.08, 0);
    assert.equal(pose.glance, 0);
    assert.ok(Math.abs(pose.yaw - start - 0.08) < 1e-10);
    stepWalk(pose, 1, 0, false, 0.05, span, stops);
    assert.ok(pose.z < 0.31);
  });
  it("uses camera-relative, normalized input at variable speed", () => {
    const move = (forward: number, right: number, sprint: boolean, yaw = 0) => {
      const pose = { x: 0, z: 0, pitch: 0, yaw };
      stepWalk(pose, forward, right, sprint, 0.05, span, stops);
      return pose;
    };
    const f = move(1, 0, false);
    const diag = move(1, 1, false);
    const stick = move(0.5, 0, false);
    const rotated = move(1, 0, false, Math.PI / 2);
    assert.ok(f.x > 0 && f.z === 0);
    assert.ok(Math.abs(Math.hypot(diag.x, diag.z) - f.x) < 1e-10);
    assert.equal(stick.x, f.x / 2);
    assert.ok(move(1, 0, true).x > f.x);
    assert.ok(Math.abs(rotated.x) < 1e-10 && rotated.z === f.x);
  });
  it("respects the edges after abrupt turns or suspended frames", () => {
    const pose = spawnWalk(4, span, false);
    for (let i = 0; i < 1500; i++) {
      turnWalk(pose, Math.cos(i * 0.24), Math.sin(i * 0.18) * 33);
      assert.ok(Math.abs(pose.pitch) < Math.PI / 2 && Math.abs(pose.yaw) <= Math.PI);
      const oldX = pose.x;
      assertOnDeck(pose, stepWalk(pose, Math.sin(i * 0.05), Math.sin(i * 0.02), true, 20, span, stops));
      assert.ok(Math.abs(pose.x - oldX) < 0.5);
    }
  });
});
