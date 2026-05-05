import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import type { SceneConfig } from "../../world/types";

import CosmoDust from "../3d/CosmoDust";
import PlaneGroup from "../3d/PlaneGroup";
import Sphere from "../3d/Sphere";

type CosmosSceneProps = {
  sceneConfig: SceneConfig;
};

const COSMOS_CAMERA_POSITION: [number, number, number] = [0, 0, 9];

export default function CosmosScene({ sceneConfig }: CosmosSceneProps) {
  return (
    <Canvas
      camera={{
        position: COSMOS_CAMERA_POSITION,
        fov: 50,
        near: 0.05,
        far: 2000,
      }}
      style={{ backgroundColor: sceneConfig.background }}
      className="absolute w-full h-full bg-black"
      frameloop="always"
    >
      <ambientLight intensity={3} color="#E2E0F4" />
      <Suspense fallback={null}>
        <CosmoDust />
        <Sphere />
        <PlaneGroup />
      </Suspense>
    </Canvas>
  );
}
