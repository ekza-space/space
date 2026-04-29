import React, { useRef, useEffect, useState } from "react";
import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import * as TWEEN from "@tweenjs/tween.js";
import { Tween, Group as TweenGroup } from "@tweenjs/tween.js";
import { OrbitingSatellite } from "./OrbitCube";
import { Text, Billboard } from "@react-three/drei";
import { ipfsGatewayUrl } from "../../utils/ipfsGateway";
import type { AvatarPlane } from "./PlaneGroup";

const DEFAULT_PLANE_AVATAR_TEXTURE = ipfsGatewayUrl(
  "QmWTvKbPeWDwNQMFgbmWzciq7NNcwsQcBgV5jLNNhPNwF6"
);

const DEF_SIZE = 0.35;
const GROW_SIZE = 0.5;

type PlaneAvatarProps = {
  position: THREE.Vector3;
  textureUrl?: string;
  user: AvatarPlane["user"];
  onClick?: (user: AvatarPlane["user"]) => void;
};

export default function PlaneAvatar({
  position,
  textureUrl,
  user,
  onClick,
}: PlaneAvatarProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const textNameRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const texture = useLoader(
    THREE.TextureLoader,
    textureUrl || DEFAULT_PLANE_AVATAR_TEXTURE
  );

  const [isZoomed, setIsZoomed] = useState(false);
  const [showUserName, setShowUserName] = useState(false);
  const isGrowing = useRef(false);
  const isShrinking = useRef(false);
  const tweenGroup = useRef(new TweenGroup());
  const defaultCameraPosition = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.scale.set(DEF_SIZE, DEF_SIZE, DEF_SIZE);
    }
    defaultCameraPosition.current = camera.position.clone();
  }, [camera]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Backspace") {
        resetCamera();
        setIsZoomed(false);
        shrink();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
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
      .to({ x: GROW_SIZE, y: GROW_SIZE, z: GROW_SIZE }, 500)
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
      .to({ x: DEF_SIZE, y: DEF_SIZE, z: DEF_SIZE }, 500)
      .easing(TWEEN.Easing.Quadratic.InOut)
      .onComplete(() => {
        isShrinking.current = false;
      });

    tweenGroup.current.add(tween);
    tween.start();
  };

  const zoomToAvatar = (point?: THREE.Vector3) => {
    if (!point) return;

    const zoomPower = 1.1;
    const targetPosition = new THREE.Vector3(point.x, point.y, point.z);
    const offsetPosition = new THREE.Vector3(
      targetPosition.x + zoomPower,
      targetPosition.y + zoomPower,
      targetPosition.z + zoomPower
    );

    const startCameraPosition = camera.position.clone();
    const startCameraQuaternion = camera.quaternion.clone();

    camera.position.copy(offsetPosition);
    camera.lookAt(targetPosition);
    const endCameraQuaternion = camera.quaternion.clone();

    camera.position.copy(startCameraPosition);
    camera.quaternion.copy(startCameraQuaternion);

    const tweenParams = { t: 0 };
    const tweenCamera = new Tween(tweenParams)
      .to({ t: 1 }, 1500)
      .easing(TWEEN.Easing.Quadratic.InOut)
      .onUpdate(() => {
        camera.position.lerpVectors(
          startCameraPosition,
          offsetPosition,
          tweenParams.t
        );
        camera.quaternion.slerpQuaternions(
          startCameraQuaternion,
          endCameraQuaternion,
          tweenParams.t
        );
      })
      .onComplete(() => {
        camera.position.copy(offsetPosition);
        camera.quaternion.copy(endCameraQuaternion);
      });

    tweenGroup.current.add(tweenCamera);
    tweenCamera.start();
  };

  const resetCamera = () => {
    if (!defaultCameraPosition.current) return;

    const endCameraPosition = defaultCameraPosition.current.clone();
    const endCameraTarget = new THREE.Vector3(0, 0, 0);

    const startCameraPosition = camera.position.clone();
    const startCameraQuaternion = camera.quaternion.clone();

    camera.position.copy(endCameraPosition);
    camera.lookAt(endCameraTarget);
    const endCameraQuaternion = camera.quaternion.clone();

    camera.position.copy(startCameraPosition);
    camera.quaternion.copy(startCameraQuaternion);

    const tweenParams = { t: 0 };
    const tweenCamera = new Tween(tweenParams)
      .to({ t: 1 }, 1500)
      .easing(TWEEN.Easing.Quadratic.InOut)
      .onUpdate(() => {
        camera.position.lerpVectors(
          startCameraPosition,
          endCameraPosition,
          tweenParams.t
        );
        camera.quaternion.slerpQuaternions(
          startCameraQuaternion,
          endCameraQuaternion,
          tweenParams.t
        );
      })
      .onComplete(() => {
        camera.position.copy(endCameraPosition);
        camera.quaternion.copy(endCameraQuaternion);
      });

    tweenGroup.current.add(tweenCamera);
    tweenCamera.start();
  };

  const handlePlaneClick = (event: ThreeEvent<MouseEvent>) => {
    event?.stopPropagation?.();

    if (isZoomed) {
      setIsZoomed(false);
      shrink();
      resetCamera();
      setShowUserName(false);
    } else {
      setIsZoomed(true);
      grow();
      zoomToAvatar(event?.point);
      setShowUserName(true);
    }

    if (onClick) onClick(user);
  };

  return (
    <group position={position}>
      {/* Three small orbits around each user */}
      <OrbitingSatellite
        position={[0, 0, 0]}
        orbitRadius={0.35}
        sphereRadius={0.015}
      />
      <OrbitingSatellite
        position={[0, 0, 0]}
        orbitRadius={0.45}
        sphereRadius={0.012}
        rotate={[25, 15, 5]}
      />
      <OrbitingSatellite
        position={[0, 0, 0]}
        orbitRadius={0.55}
        sphereRadius={0.01}
        rotate={[-20, 35, 15]}
      />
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

