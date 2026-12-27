import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import {
  BallCollider,
  CapsuleCollider,
  RigidBody,
  useRapier,
} from "@react-three/rapier";
import type { RapierRigidBody } from "@react-three/rapier";
import { Vector3 } from "three";

import {
  mergeInputFrames,
  useEngineInputStore,
} from "../input";
import type {
  EngineInputFrame,
  PlayerAnimationState,
  PlayerPose,
  Vector3Tuple,
} from "../types";
import { castPlayerGroundRay } from "./grounding";
import {
  animationStateForInput,
  hasDirectionalInput,
  normalizeAngle,
  SPRINT_MULTIPLIER,
} from "./movement";

const DEFAULT_SPEED = 10;
const DEFAULT_JUMP_VELOCITY = 7.5;
const DEFAULT_TURN_SPEED = 12;

export type PlayerBodyShape =
  | { kind: "capsule"; halfHeight: number; radius: number }
  | { kind: "ball"; radius: number };

export const DEFAULT_AVATAR_BODY: PlayerBodyShape = {
  kind: "capsule",
  halfHeight: 0.75,
  radius: 0.5,
};

export const DEFAULT_FALLBACK_BODY: PlayerBodyShape = {
  kind: "ball",
  radius: 2,
};

export function playerBodyGroundDistance(shape: PlayerBodyShape): number {
  return shape.kind === "capsule" ? shape.halfHeight + shape.radius : shape.radius;
}

export type PlayerControllerRenderState = {
  rotationRef: { readonly current: number };
  animationState: PlayerAnimationState;
};

export type PlayerControllerProps = {
  bodyShape?: PlayerBodyShape;
  controlsEnabled?: boolean;
  spawnPosition?: Vector3Tuple;
  spawnYaw?: number;
  /** Change to return to the latest start without recreating the avatar. */
  respawnRequest?: number;
  fallResetY?: number;
  enableFallReset?: boolean;
  speed?: number;
  jumpVelocity?: number;
  turnSpeed?: number;
  onPose?: (pose: PlayerPose) => void;
  children: (state: PlayerControllerRenderState) => ReactNode;
};

/**
 * Transport-agnostic player simulation.
 *
 * This component owns the Rapier body and translates an input frame into a
 * pose. Networking, identity, labels and avatar presentation stay in host
 * adapters so the same controller can drive an offline demo or a networked
 * Space without importing Socket.IO or Solana.
 */
export function PlayerController({
  bodyShape = DEFAULT_AVATAR_BODY,
  controlsEnabled = true,
  spawnPosition = [0, 2, 0],
  respawnRequest = 0,
  spawnYaw,
  fallResetY = -25,
  enableFallReset = true,
  speed = DEFAULT_SPEED,
  jumpVelocity = DEFAULT_JUMP_VELOCITY,
  turnSpeed = DEFAULT_TURN_SPEED,
  onPose,
  children,
}: PlayerControllerProps) {
  // Rapier treats changes to position as teleports. Moving a start platform
  // during multiplayer editing should only affect the next respawn.
  const initialPosition = useRef(spawnPosition);
  const lastRespawn = useRef(respawnRequest);
  const rigidBodyRef = useRef<RapierRigidBody | null>(null);
  const { world: rapierWorld, rapier: rapier3d } = useRapier();
  const [, getKeyboard] = useKeyboardControls();
  const virtualControls = useEngineInputStore();
  const rotationRef = useRef(spawnYaw ?? 0);
  const [animationState, setAnimationState] =
    useState<PlayerAnimationState>("idle");
  const animationStateRef = useRef<PlayerAnimationState>("idle");
  const vectors = useMemo(
    () => ({
      direction: new Vector3(),
      front: new Vector3(),
      side: new Vector3(),
    }),
    []
  );

  // The frame loop stops in a hidden tab. Clear horizontal momentum before
  // Rapier can integrate it on resume, even if no input frame ran on blur.
  useEffect(() => {
    const stopWalking = () => {
      const body = rigidBodyRef.current;
      if (!document.hidden || !body?.isValid()) return;
      body.setLinvel({ x: 0, y: body.linvel().y, z: 0 }, true);
    };
    document.addEventListener("visibilitychange", stopWalking);
    return () => document.removeEventListener("visibilitychange", stopWalking);
  }, []);

  useFrame((frame, frameDelta) => {
    const input = mergeInputFrames(
      getKeyboard() as Partial<EngineInputFrame>,
      virtualControls.get(),
      controlsEnabled
    );
    const movement = hasDirectionalInput(input);
    const nextAnimationState = animationStateForInput(input);
    const sprint = nextAnimationState === "run";
    if (nextAnimationState !== animationStateRef.current) {
      animationStateRef.current = nextAnimationState;
      setAnimationState(nextAnimationState);
    }

    const rigidBody = rigidBodyRef.current;
    if (!rigidBody) return;

    const velocity = rigidBody.linvel();

    const translation = rigidBody.translation();
    if (lastRespawn.current !== respawnRequest || (enableFallReset && translation.y < fallResetY)) {
      lastRespawn.current = respawnRequest;
      if (spawnYaw !== undefined) rotationRef.current = spawnYaw;
      rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      rigidBody.setTranslation(
        { x: spawnPosition[0], y: spawnPosition[1], z: spawnPosition[2] },
        true
      );
      return;
    }

    onPose?.({
      position: [translation.x, translation.y, translation.z],
      rotationY: rotationRef.current,
      sprint,
    });

    vectors.front.set(0, 0, Number(input.backward) - Number(input.forward));
    vectors.side.set(Number(input.left) - Number(input.right), 0, 0);
    vectors.direction
      .subVectors(vectors.front, vectors.side)
      .normalize()
      .multiplyScalar(speed * (sprint ? SPRINT_MULTIPLIER : 1))
      .applyEuler(frame.camera.rotation);

    if (movement) {
      const targetRotation = normalizeAngle(
        Math.atan2(-vectors.direction.z, vectors.direction.x) - 4.6
      );
      const angleDelta = normalizeAngle(targetRotation - rotationRef.current);
      const smoothing = 1 - Math.exp(-turnSpeed * frameDelta);
      const nextRotation = normalizeAngle(
        rotationRef.current + angleDelta * smoothing
      );
      rotationRef.current = nextRotation;
    }

    const groundDistance = playerBodyGroundDistance(bodyShape);
    const hit = castPlayerGroundRay(
      rapierWorld,
      new rapier3d.Ray(rigidBody.translation(), { x: 0, y: -1, z: 0 }),
      groundDistance + 0.15,
      rigidBody
    );
    const grounded =
      hit && hit.collider && hit.timeOfImpact <= groundDistance + 0.1;

    if (controlsEnabled && movement) {
      rigidBody.setLinvel(
        { x: vectors.direction.x, y: velocity.y, z: vectors.direction.z },
        true
      );
    } else if (grounded) {
      rigidBody.setLinvel({ x: 0, y: velocity.y, z: 0 }, true);
    }

    if (input.jump && grounded) {
      rigidBody.setLinvel({ x: 0, y: jumpVelocity, z: 0 }, true);
    }
  });

  return (
    <RigidBody
      ref={rigidBodyRef}
      colliders={false}
      mass={1}
      type="dynamic"
      ccd
      position={initialPosition.current}
      enabledRotations={[false, false, false]}
      angularDamping={8}
    >
      {children({ rotationRef, animationState })}
      {bodyShape.kind === "capsule" ? (
        <CapsuleCollider args={[bodyShape.halfHeight, bodyShape.radius]} />
      ) : (
        <BallCollider args={[bodyShape.radius]} />
      )}
    </RigidBody>
  );
}
