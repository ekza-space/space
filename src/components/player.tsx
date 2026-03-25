// @ts-nocheck
import * as THREE from "three";
import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useKeyboardControls, Text } from "@react-three/drei";
import {
  BallCollider,
  CapsuleCollider,
  RigidBody,
  useRapier,
} from "@react-three/rapier";
import type { RigidBodyApi } from "@react-three/rapier";

import { Character, UserWrapper } from "./character";
import { useVirtualControlsStore } from "./input/VirtualControlsContext";
import { ipfsGatewayUrl } from "../utils/ipfsGateway";

const PLAYER_NAME_FONT_URL = ipfsGatewayUrl(
  "QmfR5nD3dZwZF9ZmSs9XJiLhzVA4p1FtuvPYJCQyjPCTqD"
);

const SPEED = 10;
const direction = new THREE.Vector3();
const frontVector = new THREE.Vector3();
const sideVector = new THREE.Vector3();
const CAPSULE_HALF_HEIGHT = 0.75;
const CAPSULE_RADIUS = 0.5;
const FOOT_TO_CENTER = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS;
const FALLBACK_SPHERE_RADIUS = 2;
const ROTATION_STEP = 0.1;
const TWO_PI = Math.PI * 2;

const roundRotation = (value: number) => Number(value.toFixed(1));
const normalizeAngle = (angle: number) => {
  const wrapped = ((angle + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  return wrapped;
};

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

  day = false;

  return (
    <Text
      font={PLAYER_NAME_FONT_URL}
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
export function Player({
  charPath = "",
  charName = "",
  socket,
  chatMessage,
  controlsEnabled = true,
  spawnPosition = [0, 2, 0],
  fallResetY = -25,
  enableFallReset = true,
}: {
  charPath?: string;
  charName?: string;
  socket?: any;
  chatMessage?: string;
  controlsEnabled?: boolean;
  spawnPosition?: [number, number, number];
  fallResetY?: number;
  enableFallReset?: boolean;
}) {
  const ref = useRef<RigidBodyApi | null>(null);
  const hasAvatar = Boolean(charPath);
  const [textPosition, setTextPosition] = useState<THREE.Vector3>(
    () => new THREE.Vector3()
  );
  const { world: rapierWorld, rapier: rapier3d } = useRapier();
  const [, getKeys] = useKeyboardControls();
  const virtualControls = useVirtualControlsStore();
  const [rotationY, setRotationY] = useState(0);

  const [curLocation, setCurLocation] = useState([0, 0, 0]);
  const [prevLocation, setPrevLocation] = useState([0, 0, 0]);
  /** Until Rapier settles, server still has default [0,0,0]; sync often so others see correct Y. */
  const moveBootstrapFrames = useRef(0);

  useFrame((state) => {
    const keyboard = controlsEnabled
      ? getKeys()
      : {
          forward: false,
          backward: false,
          left: false,
          right: false,
          jump: false,
        };
    const virtual = controlsEnabled
      ? virtualControls.get()
      : {
          forward: false,
          backward: false,
          left: false,
          right: false,
          jump: false,
        };

    const forward = Boolean(keyboard.forward || virtual.forward);
    const backward = Boolean(keyboard.backward || virtual.backward);
    const left = Boolean(keyboard.left || virtual.left);
    const right = Boolean(keyboard.right || virtual.right);
    const jump = Boolean(keyboard.jump || virtual.jump);
    let movement = forward || backward || left || right;
    if (!ref.current) return;

    const velocity = ref.current.linvel();

    // respawn if fell below the world (acts like a huge invisible plane below)
    if (enableFallReset) {
      const t0 = ref.current.translation();
      if (t0.y < fallResetY) {
        ref.current.setLinvel({ x: 0, y: 0, z: 0 });
        ref.current.setAngvel({ x: 0, y: 0, z: 0 });
        ref.current.setTranslation(
          { x: spawnPosition[0], y: spawnPosition[1], z: spawnPosition[2] },
          true
        );
        return;
      }
    }

    // check if need to send to socket.io
    const curLoc = ref.current.translation();
    const loc: [number, number, number] = [curLoc.x, curLoc.y, curLoc.z];
    setCurLocation(loc);
    let comparison = loc.map((i, n) => {
      return Math.abs(prevLocation[n] - i);
    });
    let updatePosition = Math.max(...comparison) > 0.05;
    const bootstrapping = moveBootstrapFrames.current < 36;
    if (bootstrapping) moveBootstrapFrames.current += 1;
    if (socket && (updatePosition || bootstrapping)) {
      setPrevLocation(loc);
      let playerData = { id: socket.id, position: loc, rotation: rotationY };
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

    const t = ref.current.translation();
    setTextPosition(new THREE.Vector3(t.x, t.y, t.z));
    // model rotation
    const rotationTo = roundRotation(
      normalizeAngle(Math.atan2(-direction.z, direction.x) - 4.6)
    );
    if (movement) {
      const delta = normalizeAngle(rotationTo - rotationY);
      if (Math.abs(delta) <= ROTATION_STEP) {
        setRotationY(rotationTo);
      } else {
        const nextRotation = rotationY + Math.sign(delta) * ROTATION_STEP;
        setRotationY(roundRotation(normalizeAngle(nextRotation)));
      }
    }

    // ground check
    const world = rapierWorld.raw();
    const groundCheckDistance = hasAvatar
      ? FOOT_TO_CENTER
      : FALLBACK_SPHERE_RADIUS;
    const hit = world.castRay(
      new rapier3d.Ray(ref.current.translation(), { x: 0, y: -1, z: 0 }),
      groundCheckDistance + 0.15,
      true
    );
    const grounded =
      hit && hit.collider && hit.toi <= groundCheckDistance + 0.1;

    const shouldDrive = controlsEnabled && movement;
    if (shouldDrive) {
      ref.current.setLinvel(
        { x: direction.x, y: velocity.y, z: direction.z },
        true
      );
    } else if (grounded) {
      ref.current.setLinvel({ x: 0, y: velocity.y, z: 0 }, true);
    }

    // jumping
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
        ccd
        position={spawnPosition}
        enabledRotations={[false, false, false]}
        angularDamping={8}
      >
        {hasAvatar ? (
          <Character
            key={charPath}
            rotationY={rotationY}
            charPath={charPath}
            charName={charName}
            playerName={charName}
            chatMessage={chatMessage}
            controlsEnabled={controlsEnabled}
          />
        ) : (
          <UserWrapper
            position={[0, 0, 0]}
            radius={FALLBACK_SPHERE_RADIUS}
            name={charName ? charName : "undefined"}
            chatMessage={chatMessage}
          />
        )}

        {hasAvatar ? (
          <CapsuleCollider args={[CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS]} />
        ) : (
          <BallCollider args={[FALLBACK_SPHERE_RADIUS]} />
        )}
      </RigidBody>
    </>
  );
}
