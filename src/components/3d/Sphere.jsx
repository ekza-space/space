import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitingCube, OrbitingSatellite } from "./OrbitCube";

export default function Sphere() {
  const groupRef = useRef();

  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.x -= 0.0003;
      groupRef.current.rotation.y -= 0.0003;
    }
  });

  return (
    <group ref={groupRef}>
      <lineSegments>
        <wireframeGeometry args={[new THREE.IcosahedronGeometry(0.7, 3)]} />
        <lineBasicMaterial color="white" transparent opacity={0.3} />
      </lineSegments>

      <OrbitingSatellite position={[0, 0, 0]} />
    </group>
  );
}

