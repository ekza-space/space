// @ts-nocheck
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Suspense } from "react";

import CosmoDust from "../3d/CosmoDust";
import PlaneGroup from "../3d/PlaneGroup";

type SceneConfig = {
  background: string;
};

type CosmosSceneProps = {
  sceneConfig: SceneConfig;
};

export default function CosmosScene({ sceneConfig }: CosmosSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5] }}
      style={{ backgroundColor: sceneConfig.background }}
    >
      <Suspense fallback={null}>
        <CosmoDust />
        <PlaneGroup />
        <ambientLight intensity={0.5} />
        <OrbitControls enablePan enableZoom enableRotate />
      </Suspense>
    </Canvas>
  );
}
