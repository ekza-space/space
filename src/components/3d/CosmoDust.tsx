import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const particlesCount = 100_000;

function CosmoDust({ count = particlesCount }: { count?: number }) {
  const groupRef = useRef<THREE.Group>(null);

  const particles = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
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

  useLayoutEffect(() => {
    particles.setDrawRange(0, Math.max(0, Math.min(count, particlesCount)));
  }, [particles, count]);

  useEffect(() => {
    return () => {
      particles.dispose();
    };
  }, [particles]);

  const speed = 11;
  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y += 0.00001 * speed;
    }
  });

  return (
    <group ref={groupRef}>
      <points geometry={particles} visible={count > 0}>
        <pointsMaterial size={1} color="white" transparent opacity={1} />
      </points>
    </group>
  );
}

export default memo(CosmoDust);
