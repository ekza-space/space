import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { Model } from "./Model";

export function Ground(props) {
  return (
    <RigidBody {...props} type="fixed" colliders={false}>
      <Model fileName={"platform.glb"} />
      <CuboidCollider args={[1000, 2, 1000]} position={[0, -2, 0]} />
    </RigidBody>
  );
}
