import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

// @ts-nocheck
function CosmoDust() {
  const groupRef = useRef();

  const particles = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const particlesCount = 100_000;
    const positions = new Float32Array(particlesCount * 3);

    const delta = 2000;
    for (let i = 0; i < particlesCount; i++) {
      positions[i * 3] = Math.random() * delta - 1000;
      positions[i * 3 + 1] = Math.random() * delta - 1000;
      positions[i * 3 + 2] = Math.random() * delta - 1000;
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);

  const speed = 11;
  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y += 0.00001 * speed;
    }
  });

  return (
    <group ref={groupRef}>
      <points geometry={particles}>
        <pointsMaterial size={1} color="white" transparent opacity={1} />
      </points>
    </group>
  );
}

export default React.memo(CosmoDust);

