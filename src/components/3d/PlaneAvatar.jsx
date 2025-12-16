import React, { useRef, useEffect, useState } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import * as TWEEN from "@tweenjs/tween.js";
import { Tween, Group } from "@tweenjs/tween.js";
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
  const isGrowing = useRef(false);
  const isShrinking = useRef(false);
  const tweenGroup = useRef(new Group());

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.scale.set(DEF_SIZE, DEF_SIZE, DEF_SIZE);
    }
  }, []);

  useFrame(() => {
    if (meshRef.current) meshRef.current.lookAt(camera.position);
    if (textNameRef.current) textNameRef.current.lookAt(camera.position);
    tweenGroup.current.update();
  });

  const grow = () => {
    if (!meshRef.current || isGrowing.current || isShrinking.current) return;
    isGrowing.current = true;
    setShowUserName(true);

    const tween = new Tween(meshRef.current.scale)
      .to({ x: GROW_SIZE, y: GROW_SIZE, z: GROW_SIZE }, 350)
      .easing(TWEEN.Easing.Quadratic.InOut)
      .onComplete(() => {
        isGrowing.current = false;
      });

    tweenGroup.current.add(tween);
    tween.start();
  };

  const shrink = () => {
    if (isZoomed) return;
    if (!meshRef.current || isShrinking.current) return;
    isShrinking.current = true;
    setShowUserName(false);

    const tween = new Tween(meshRef.current.scale)
      .to({ x: DEF_SIZE, y: DEF_SIZE, z: DEF_SIZE }, 350)
      .easing(TWEEN.Easing.Quadratic.InOut)
      .onComplete(() => {
        isShrinking.current = false;
      });

    tweenGroup.current.add(tween);
    tween.start();
  };

  const handlePlaneClick = () => {
    setIsZoomed((prev) => !prev);
    if (onClick) onClick(user);
  };

  return (
    <group position={position}>
      {/* Three small orbits around each user */}
      <OrbitingSatellite position={[0, 0, 0]} orbitRadius={0.35} sphereRadius={0.015} />
      <OrbitingSatellite position={[0, 0, 0]} orbitRadius={0.45} sphereRadius={0.012} rotate={[25, 15, 5]} />
      <OrbitingSatellite position={[0, 0, 0]} orbitRadius={0.55} sphereRadius={0.01} rotate={[-20, 35, 15]} />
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

