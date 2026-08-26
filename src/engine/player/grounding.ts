import type { RapierContext, RapierRigidBody } from "@react-three/rapier";

type RapierWorld = RapierContext["world"];
type RapierRay = Parameters<RapierWorld["castRay"]>[0];
type RapierRayHit = ReturnType<RapierWorld["castRay"]>;

/** Cast toward the ground without treating the player's own collider as a hit. */
export function castPlayerGroundRay(
  world: Pick<RapierWorld, "castRay">,
  ray: RapierRay,
  maxTimeOfImpact: number,
  playerBody: RapierRigidBody
): RapierRayHit {
  return world.castRay(
    ray,
    maxTimeOfImpact,
    true,
    undefined,
    undefined,
    undefined,
    playerBody
  );
}
