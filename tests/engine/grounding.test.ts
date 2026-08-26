import assert from "node:assert/strict";
import { describe, it } from "node:test";
import RAPIER from "@dimforge/rapier3d-compat";

import { castPlayerGroundRay } from "../../src/engine/player/grounding";

describe("player grounding", () => {
  it("ignores the player's own collider and reaches the ground", async () => {
    await RAPIER.init();

    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const playerBody = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1, 0)
      );
      const playerCollider = world.createCollider(
        RAPIER.ColliderDesc.capsule(0.45, 0.3),
        playerBody
      );
      const groundCollider = world.createCollider(
        RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, 0, 0)
      );
      world.step();
      world.updateSceneQueries();

      const ray = new RAPIER.Ray(playerBody.translation(), {
        x: 0,
        y: -1,
        z: 0,
      });
      const unfilteredHit = world.castRay(ray, 0.9, true);
      const groundHit = castPlayerGroundRay(world, ray, 0.9, playerBody);

      assert.equal(unfilteredHit?.collider.handle, playerCollider.handle);
      assert.equal(unfilteredHit?.timeOfImpact, 0);
      assert.equal(groundHit?.collider.handle, groundCollider.handle);
      assert.ok((groundHit?.timeOfImpact ?? Infinity) > 0);
    } finally {
      world.free();
    }
  });
});
