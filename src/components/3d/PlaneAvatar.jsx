import React, { useRef, useEffect, useState } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitingSatellite } from "./OrbitCube";
import { Text, Billboard } from "@react-three/drei";

// @ts-nocheck

const DEF_SIZE = 0.35;
const GROW_SIZE = 0.5;

export default function PlaneAvatar({ position, textureUrl, user, onClick }) {
  const meshRef = useRef(null);
  const textNameRef = useRef(null);
  const { camera } = useThree();
  const texture = useLoader(
    THREE.TextureLoader,
    textureUrl ||
      "https://ekza.io/ipfs/QmWTvKbPeWDwNQMFgbmWzciq7NNcwsQcBgV5jLNNhPNwF6"
  );
  const [isZoomed, setIsZoomed] = useState(false);
  const [showUserName, setShowUserName] = useState(false);

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.scale.set(DEF_SIZE, DEF_SIZE, DEF_SIZE);
    }
  }, []);

  useFrame(() => {
    if (meshRef.current) meshRef.current.lookAt(camera.position);
    if (textNameRef.current) textNameRef.current.lookAt(camera.position);
  });

  const grow = () => {
    if (!meshRef.current) return;
    meshRef.current.scale.set(GROW_SIZE, GROW_SIZE, GROW_SIZE);
    setShowUserName(true);
  };

  const shrink = () => {
    if (isZoomed) return;
    if (!meshRef.current) return;
    meshRef.current.scale.set(DEF_SIZE, DEF_SIZE, DEF_SIZE);
    setShowUserName(false);
  };

  const handlePlaneClick = () => {
    setIsZoomed((prev) => !prev);
    if (onClick) onClick(user);
  };

  return (
    <group position={position}>
      <OrbitingSatellite position={[0, 0, 0]} />
      <mesh
        ref={meshRef}
        position={[0, 0, 0]}
        onClick={handlePlaneClick}
        onPointerOver={grow}
        onPointerOut={shrink}
      >
        <circleGeometry args={[0.35, 64]} />
        <meshBasicMaterial map={texture} />
      </mesh>

      {showUserName && (
        <Billboard position={[0, 0.4, 0]}>
          <Text
            ref={textNameRef}
            fontSize={0.1}
            color="white"
            anchorX="center"
            anchorY="middle"
          >
            {user?.name || user?.profile?.nickname || "Unnamed"}
          </Text>
        </Billboard>
      )}
    </group>
  );
}

