// @ts-nocheck
import * as THREE from "three";
import * as RAPIER from "@dimforge/rapier3d-compat";
import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useKeyboardControls, Text } from "@react-three/drei";
import { CapsuleCollider, RigidBody, useRapier } from "@react-three/rapier";
import type { RigidBodyApi } from "@react-three/rapier";

import { Character, UserWrapper } from "./character";

const SPEED = 10;
const direction = new THREE.Vector3();
const frontVector = new THREE.Vector3();
const sideVector = new THREE.Vector3();

export function PlayerName({
  textPosition,
  name = "undefined",
}: {
  textPosition: THREE.Vector3;
  name?: string;
}) {
  const ref = useRef<THREE.Group>(null);

  let day = Boolean(localStorage.getItem("day") === "true");

  useFrame(({ camera }) => {
    ref.current.quaternion.copy(camera.quaternion);
    ref.current.position.set(
      textPosition.x,
      textPosition.y + 7.5,
      textPosition.z
    );
  });

  return (
    <Text
      font={
        "https://ekza.io/ipfs/QmfR5nD3dZwZF9ZmSs9XJiLhzVA4p1FtuvPYJCQyjPCTqD"
      }
      ref={ref}
      characters="Loading!"
      scale={10}
      color={day ? "black" : "white"}
    >
      {name}
    </Text>
  );
}

// todo: refactor with TS
export function Player({ charPath = "", charName = "", socket }) {
  const ref = useRef<RigidBodyApi | null>(null);
  const [textPosition, setTextPosition] = useState<THREE.Vector3>(
    () => new THREE.Vector3()
  );
  const rapier = useRapier();
  const [, getKeys] = useKeyboardControls();
  const [rotationY, setRotationY] = useState(0);

  const [curLocation, setCurLocation] = useState([0, 0, 0]);
  const [prevLocation, setPrevLocation] = useState([0, 0, 0]);

  useFrame((state) => {
    const { forward, backward, left, right, jump } = getKeys();
    let movement = forward || backward || left || right;
    if (!ref.current) return;

    const velocity = ref.current.linvel();

    // check if need to send to socket.io
    const curLoc = ref.current.translation();
    const loc: [number, number, number] = [curLoc.x, curLoc.y, curLoc.z];
    setCurLocation(loc);
    let comparison = loc.map((i, n) => {
      return Math.abs(prevLocation[n] - i);
    });
    let updatePosition = Math.max(...comparison) > 0.05;
    if (updatePosition && socket) {
      setPrevLocation(loc);
      let playerData = { id: socket.id, position: loc, rotation: rotationY };
      console.log("send socket data: ", playerData);
      socket.emit("move", playerData);
    }
    //finish check if need to send to socket.io

    // movement
    frontVector.set(0, 0, backward - forward);
    sideVector.set(left - right, 0, 0);
    direction
      .subVectors(frontVector, sideVector)
      .normalize()
      .multiplyScalar(SPEED)
      .applyEuler(state.camera.rotation);

    ref.current.setLinvel({ x: direction.x, y: velocity.y, z: direction.z });

    const t = ref.current.translation();
    setTextPosition(new THREE.Vector3(t.x, t.y, t.z));
    // DEBUG
    if (forward) {
      console.log("camera pos:", state.camera.position);
      console.log("ref: ", ref);
      // console.log("textPosition", textPosition);
      console.log("camera: ", state.camera);
    }

    // model rotation
    let rotationTo = Number(
      (Math.atan2(-direction.z, direction.x) - 4.6).toFixed(1)
    );
    if (movement) {
      console.log("current rotation: ", rotationY);
      console.log("rotation to: ", rotationTo);
      if (rotationY < rotationTo) {
        setRotationY(Number((rotationY + 0.1).toFixed(1)));
      }
      if (rotationY > rotationTo) {
        setRotationY(Number((rotationY - 0.1).toFixed(1)));
      }
    }

    // jumping
    const world = rapier.world.raw();
    const ray = world.castRay(
      new RAPIER.Ray(ref.current.translation(), { x: 0, y: -1, z: 0 })
    );
    const grounded = ray && ray.collider && Math.abs(ray.toi) <= 1.75;
    if (jump && grounded) ref.current.setLinvel({ x: 0, y: 7.5, z: 0 });
  });

  return (
    <>
      {/* <PlayerName name={charName} textPosition={textPosition} /> */}
      <RigidBody
        ref={ref}
        colliders={false}
        mass={1}
        type="dynamic"
        position={[0, -1, 0]}
        enabledRotations={[false, true, false]}
      >
        {charPath ? (
          <Character
            key={charPath}
            rotationY={rotationY}
            charPath={charPath}
            charName={charName}
            playerName={charName}
          />
        ) : (
          <UserWrapper name={charName ? charName : "undefined"} />
        )}

        <CapsuleCollider args={[0.75, 0.5]} />
      </RigidBody>
    </>
  );
}
