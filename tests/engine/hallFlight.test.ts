import { test } from "node:test";
import assert from "node:assert/strict";
import { InstancedMesh } from "three";
import { growMeadow } from "../../src/features/portal-hall/meadow";
import { flight } from "../../src/features/portal-hall/flight";

test("the summer and festive meadows share a single butterfly batch, including mobile", () => {
  for (const ground of ["grass", "drifts"] as const) {
    for (const mobile of [false, true]) {
      const field = growMeadow(mobile, ground);
      assert.ok(field.air);
      const batches = field.air.children.filter(child => child instanceof InstancedMesh);
      assert.equal(batches.length, 1);
      const swarm = batches[0];
      assert.ok(swarm.count > 10 && swarm.count <= (mobile ? 32 : 48));
      assert.ok(field.air.children.includes(field.dust));
      const matrix = swarm.instanceMatrix.array;
      const folds = swarm.geometry.getAttribute("fold");
      const start = matrix.slice();
      const wings = folds.array.slice();
      const previous = start.slice();
      // Sample more than one complete circuit, including landings and turns.
      for (let frame = 1; frame <= 420; frame++) {
        field.time.value = frame / 30;
        field.fly();
        for (let i = 0; i < swarm.count; i++) {
          const n = i * 16 + 12;
          const speed = 30 * Math.hypot(
            matrix[n] - previous[n], matrix[n + 1] - previous[n + 1], matrix[n + 2] - previous[n + 2],
          );
          assert.ok(speed < 5, "a visit should never jump to a distant patch");
          assert.ok(matrix[n + 1] > .2 && matrix[n + 1] < 4);
          assert.ok(Math.abs(folds.getX(i)) < Math.PI / 2);
        }
        previous.set(matrix);
      }
      assert.notDeepEqual(matrix, start);
      assert.notDeepEqual(folds.array, wings);
      field.time.value = 0;
      field.fly();
      assert.deepEqual(matrix, start);
      assert.deepEqual(folds.array, wings);
    }
  }
  assert.equal(growMeadow(true, "snow").air, null);
});

test("a butterfly perches on each flower, and skips a bed with too few nearby blooms", () => {
  const flowers = [[1, 0], [0, 1], [-1, 0], [12, 0]].map(([x, z]) => ({
    at: [x, 0, z] as [number, number, number],
    size: [1, 1, 1] as [number, number, number],
    angle: 0,
  }));
  const time = { value: 0 };
  const { swarm, fly } = flight([[0, 0], [12, 0]], flowers, time, true);
  assert.equal(swarm.count, 1);
  const visits = new Set<number>();
  for (let frame = 0; frame < 450; frame++) {
    time.value = frame / 30;
    fly();
    const m = swarm.instanceMatrix.array;
    if (m[13] > .61) continue;
    const stop = flowers.findIndex(({ at }) => Math.hypot(m[12] - at[0], m[14] - at[2]) < .2);
    assert.ok(stop >= 0);
    visits.add(stop);
  }
  assert.deepEqual(visits, new Set([0, 1, 2]));
});
