import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { RigidBody } from "@react-three/rapier";

export function Model(props) {
  const { fileName } = props;
  // Use absolute path so routing (e.g. /space/:id) doesn't break asset loading
  const modelPath = `/models/${fileName}`;
  console.log("mode path: ", modelPath);
  const gltf = useLoader(GLTFLoader, modelPath);

  return (
    <RigidBody {...props} type="fixed" colliders={false}>
      <primitive object={gltf.scene} />
    </RigidBody>
  );
}
