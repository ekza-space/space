import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sphere, Line } from "@react-three/drei";
import * as THREE from "three";

const ORBIT_SPEED = 2;

export function OrbitingCube({
  rotate,
  orbitRadius = 3,
  sphereRadius = 0.01,
  followers = 30,
}) {
  const geoRef = useRef();
  const groupOrbitRef = useRef();
  const randomiser = Math.random() * followers;
  const rand = Math.floor(Math.random() * 100) + 1;

  let rotationEuler;
  if (Array.isArray(rotate)) {
    rotationEuler = new THREE.Euler(
      THREE.MathUtils.degToRad(rotate[0] || 0),
      THREE.MathUtils.degToRad(rotate[1] || 0),
      THREE.MathUtils.degToRad(rotate[2] || 0)
    );
  } else {
    rotationEuler = new THREE.Euler(0, 0, THREE.MathUtils.degToRad(rotate || 0));
  }
  const rotationMatrix = new THREE.Matrix4();
  rotationMatrix.makeRotationFromEuler(rotationEuler);

  useFrame(({ clock }) => {
    const elapsedTime = clock.getElapsedTime() + rand;
    const angle = elapsedTime * 1;
    const x = orbitRadius * Math.cos(angle);
    const y = orbitRadius * Math.sin(angle);
    const pos = new THREE.Vector3(x, y, 0);
    pos.applyMatrix4(rotationMatrix);
    geoRef.current.position.set(pos.x, pos.y, pos.z);

    if (groupOrbitRef.current) {
      groupOrbitRef.current.rotation.x -= 0.0003 * ORBIT_SPEED * randomiser;
      groupOrbitRef.current.rotation.y -= 0.0003 * ORBIT_SPEED * randomiser;
    }
  });

  return (
    <group ref={groupOrbitRef}>
      <Line
        points={new THREE.EllipseCurve(0, 0, orbitRadius, orbitRadius).getPoints(
          100
        )}
        rotate
        color="white"
        lineWidth={0.3}
        rotation={rotationEuler}
      />

      <Sphere ref={geoRef} args={[sphereRadius, 12, 12]}>
        <meshStandardMaterial color="rgb(100, 200, 255)" />
      </Sphere>
    </group>
  );
}

export function OrbitingSatellite({
  position = [0, 0, 0],
  rotate = [Math.random() * 360, Math.random() * 360, Math.random() * 360],
  orbitRadius = 1.3,
  sphereRadius = 0.01,
}) {
  return (
    <group position={position}>
      <OrbitingCube
        rotate={rotate}
        orbitRadius={orbitRadius}
        sphereRadius={sphereRadius}
      />
    </group>
  );
}

