// @ts-nocheck
import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";

import CosmoDust from "../3d/CosmoDust";
import PlaneGroup from "../3d/PlaneGroup";
import Sphere from "../3d/Sphere";

type SceneConfig = {
  background: string;
};

type CosmosSceneProps = {
  sceneConfig: SceneConfig;
};

export default function CosmosScene({ sceneConfig }: CosmosSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 9], fov: 50, near: 0.05, far: 2000 }}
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
