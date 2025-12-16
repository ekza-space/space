// @ts-nocheck
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Suspense } from "react";

import CosmoDust from "../3d/CosmoDust";
import PlaneGroup from "../3d/PlaneGroup";
import { OrbitingSatellite } from "../3d/OrbitCube";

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
        <group>
          <mesh>
            <sphereGeometry args={[1.4, 32, 18]} />
            <meshStandardMaterial
              color="#a5b4fc"
              wireframe
              opacity={0.45}
              transparent
              emissive="#a5b4fc"
              emissiveIntensity={0.35}
            />
          </mesh>
          {/* Triple orbits around the central sphere */}
          <OrbitingSatellite orbitRadius={0.9} sphereRadius={0.012} rotate={[0, 0, 0]} />
          <OrbitingSatellite orbitRadius={1.1} sphereRadius={0.01} rotate={[25, 10, 5]} />
          <OrbitingSatellite orbitRadius={1.3} sphereRadius={0.01} rotate={[-20, 35, -10]} />
        </group>
        <PlaneGroup />
        <ambientLight intensity={0.5} />
        <OrbitControls enablePan enableZoom enableRotate />
      </Suspense>
    </Canvas>
  );
}
