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
import type { VirtualKeys } from "./input/virtualControlsStore";
import { ipfsGatewayUrl } from "../utils/ipfsGateway";
import { REALTIME_EVENTS, type RealtimeSocket } from "../realtime/protocol";
import type { Vector3Tuple } from "../world/types";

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
const TURN_SPEED = 12; // rad/s smoothing factor for turning the model to face movement
const TWO_PI = Math.PI * 2;
const MOVE_EMIT_INTERVAL_MS = 50;
const EMPTY_KEYS: VirtualKeys = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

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
    ref.current?.quaternion.copy(camera.quaternion);
    ref.current?.position.set(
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
      color="#ffffff"
      outlineWidth={0.06}
      outlineColor="#0a0f1a"
    >
      {name}
    </Text>
  );
}

type PlayerProps = {
  charPath?: string;
  charName?: string;
  socket?: RealtimeSocket | null;
  chatMessage?: string;
  controlsEnabled?: boolean;
  spawnPosition?: Vector3Tuple;
  fallResetY?: number;
  enableFallReset?: boolean;
  onPosition?: (position: Vector3Tuple) => void;
  chatScale?: number;
  nameScale?: number;
  chatOffset?: number;
  nameOffset?: number;
  avatarScale?: number;
  chatFont?: string;
};

export function Player({
  charPath = "",
  charName = "",
  socket,
  chatMessage,
  controlsEnabled = true,
  spawnPosition = [0, 2, 0],
  fallResetY = -25,
  enableFallReset = true,
  onPosition,
  chatScale,
  nameScale,
  chatOffset,
  nameOffset,
  avatarScale,
  chatFont,
}: PlayerProps) {
  const ref = useRef<RigidBodyApi | null>(null);
  const hasAvatar = Boolean(charPath);
  const { world: rapierWorld, rapier: rapier3d } = useRapier();
  const [, getKeys] = useKeyboardControls();
  const virtualControls = useVirtualControlsStore();
  const [rotationY, setRotationY] = useState(0);
  const rotationRef = useRef(0);
  const prevLocationRef = useRef<Vector3Tuple>([0, 0, 0]);
  const lastMoveEmitAt = useRef(0);
  const moveSeqRef = useRef(0);
  /** Until Rapier settles, server still has default [0,0,0]; sync often so others see correct Y. */
  const moveBootstrapFrames = useRef(0);

  useFrame((state, frameDelta) => {
    const keyboard = controlsEnabled
      ? getKeys()
      : EMPTY_KEYS;
    const virtual = controlsEnabled
      ? virtualControls.get()
      : EMPTY_KEYS;

    const forward = Boolean(keyboard.forward || virtual.forward);
    const backward = Boolean(keyboard.backward || virtual.backward);
    const left = Boolean(keyboard.left || virtual.left);
    const right = Boolean(keyboard.right || virtual.right);
    const jump = Boolean(keyboard.jump || virtual.jump);
    const movement = forward || backward || left || right;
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
    const loc: Vector3Tuple = [curLoc.x, curLoc.y, curLoc.z];
    onPosition?.(loc);
    const comparison = loc.map((i, n) => {
      return Math.abs(prevLocationRef.current[n] - i);
    });
    const updatePosition = Math.max(...comparison) > 0.05;
    const bootstrapping = moveBootstrapFrames.current < 36;
    if (bootstrapping) moveBootstrapFrames.current += 1;
    const now = performance.now();
    const canEmitMovement =
      bootstrapping || now - lastMoveEmitAt.current >= MOVE_EMIT_INTERVAL_MS;
    if (socket?.id && canEmitMovement && (updatePosition || bootstrapping)) {
      prevLocationRef.current = loc;
      lastMoveEmitAt.current = now;
      // The server derives the sender from the socket; a client-supplied id is ignored.
      socket.emit(REALTIME_EVENTS.move, {
        position: loc,
        rotation: rotationRef.current,
        seq: ++moveSeqRef.current,
        sentAt: Date.now(),
      });
    }
    //finish check if need to send to socket.io

    // movement
    frontVector.set(0, 0, Number(backward) - Number(forward));
    sideVector.set(Number(left) - Number(right), 0, 0);
    direction
      .subVectors(frontVector, sideVector)
      .normalize()
      .multiplyScalar(SPEED)
      .applyEuler(state.camera.rotation);

    // model rotation — smooth, framerate-independent easing toward the movement
    // heading. The old code stepped by a fixed ROTATION_STEP and snapped to 0.1
    // rad; when the target angle sat between steps it flipped back and forth
    // every frame, which read as the character "trembling" while strafing.
    if (movement) {
      const rotationTo = normalizeAngle(
        Math.atan2(-direction.z, direction.x) - 4.6
      );
      const angleDelta = normalizeAngle(rotationTo - rotationRef.current);
      // Exponential easing → constant convergence rate regardless of FPS.
      const t = 1 - Math.exp(-TURN_SPEED * frameDelta);
      const next = normalizeAngle(rotationRef.current + angleDelta * t);
      rotationRef.current = next;
      setRotationY(next);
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
            playerName={charName}
            chatMessage={chatMessage}
            controlsEnabled={controlsEnabled}
            chatScale={chatScale}
            nameScale={nameScale}
            chatOffset={chatOffset}
            nameOffset={nameOffset}
            avatarScale={avatarScale}
            chatFont={chatFont}
            groundOffset={FOOT_TO_CENTER}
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
