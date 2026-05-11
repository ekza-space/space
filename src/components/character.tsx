import { useGLTF, useAnimations, useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useEffect, useRef, useState, useMemo } from "react";
import { Vector3, type Group } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils";
import { useVirtualControlsStore } from "./input/VirtualControlsContext";
import { ipfsGatewayUrl } from "../utils/ipfsGateway";
import { resolveAssetUrl } from "../assets/avatarAssets";
import type { Vector3Tuple } from "../world/types";

const DEFAULT_TEXT_FONT_URL = ipfsGatewayUrl(
  "QmfR5nD3dZwZF9ZmSs9XJiLhzVA4p1FtuvPYJCQyjPCTqD"
);

type CharacterAnimationState = "idle" | "walk";

type PlayerNameProps = {
  playerName: string;
  position?: Vector3Tuple | null;
};

type ChatBubbleProps = {
  message?: string;
  position?: Vector3Tuple | null;
  offset?: number;
};

type UserWrapperProps = {
  position?: Vector3Tuple | false;
  name?: string;
  radius?: number;
  chatMessage?: string;
};

type CharacterProps = {
  charPath: string;
  rotationY?: number;
  position?: Vector3Tuple | null;
  isLocalPlayer?: boolean;
  playerName?: string;
  chatMessage?: string;
  controlsEnabled?: boolean;
};

const EMPTY_KEYS = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};
const REMOTE_POSITION_LERP_SPEED = 18;

const resolveAvatarUrl = (path: string) => {
  if (!path || typeof path !== "string") return "";
  return resolveAssetUrl(path);
};

function PlayerName({ playerName, position }: PlayerNameProps) {
  const ref = useRef<Group>(null);
  let day = Boolean(localStorage.getItem("day") === "true");

  useFrame(({ camera }) => {
    ref.current?.quaternion.copy(camera.quaternion);
  });

  let textPos: Vector3Tuple = [0, 8, 0];
  if (position) {
    textPos = [position[0], position[1] + 8, position[2]];
  }

  day = false;
  return (
    <Text
      font={DEFAULT_TEXT_FONT_URL}
      ref={ref}
      characters="Loading!"
      position={textPos}
      // position={[position[0], position[1] + 2, position[2]]}
      scale={10}
      color={day ? "black" : "white"}
    >
      {playerName}
    </Text>
  );
}

function ChatBubble({ message, position, offset = 11 }: ChatBubbleProps) {
  const ref = useRef<Group>(null);
  let day = Boolean(localStorage.getItem("day") === "true");

  useFrame(({ camera }) => {
    if (ref.current) {
      ref.current.quaternion.copy(camera.quaternion);
    }
  });

  if (!message) return null;

  const textPos: Vector3Tuple = position
    ? [position[0], position[1] + offset, position[2]]
    : [0, offset, 0];

  day = false;

  return (
    <Text
      font={DEFAULT_TEXT_FONT_URL}
      ref={ref}
      position={textPos}
      scale={8}
      maxWidth={24}
      textAlign="center"
      outlineWidth={0.08}
      outlineOpacity={0.6}
      outlineColor="#000000"
      color={day ? "black" : "white"}
    >
      {message}
    </Text>
  );
}

export function UserWrapper({
  position = false,
  name = "Undefined",
  radius = 2,
  chatMessage = "",
}: UserWrapperProps) {
  const ref = useRef<Group>(null);
  const remoteGroupRef = useRef<Group>(null);
  const remoteTargetPositionRef = useRef(new Vector3());
  const hasRemotePosition = Array.isArray(position);
  let day = Boolean(localStorage.getItem("day") === "true");
  const labelOffset = radius + 1;

  useEffect(() => {
    if (!hasRemotePosition) return;
    remoteTargetPositionRef.current.set(position[0], position[1], position[2]);
    if (!remoteGroupRef.current) return;
    if (!remoteGroupRef.current.userData.ekzaHasInitialRemotePosition) {
      remoteGroupRef.current.position.copy(remoteTargetPositionRef.current);
      remoteGroupRef.current.userData.ekzaHasInitialRemotePosition = true;
    }
  }, [hasRemotePosition, position]);

  useFrame(({ camera }, delta) => {
    ref.current?.quaternion.copy(camera.quaternion);
    if (hasRemotePosition && remoteGroupRef.current) {
      const alpha = 1 - Math.exp(-REMOTE_POSITION_LERP_SPEED * delta);
      remoteGroupRef.current.position.lerp(remoteTargetPositionRef.current, alpha);
    }
  });

  day = false;

  if (hasRemotePosition) {
    return (
      <group ref={remoteGroupRef}>
        <Text
          font={DEFAULT_TEXT_FONT_URL}
          ref={ref}
          position={[0, labelOffset, 0]}
          scale={10}
          color={day ? "black" : "white"}
        >
          {name}
        </Text>
        <ChatBubble message={chatMessage} offset={labelOffset + 3} />
        <mesh position={[0, radius, 0]}>
          <sphereGeometry args={[radius, 16, 16]} />
          <meshStandardMaterial color={"orange"} />
        </mesh>
      </group>
    );
  }

  return (
    <>
      <Text
        font={DEFAULT_TEXT_FONT_URL}
        ref={ref}
        position={
          position
            ? [position[0], position[1] + labelOffset, position[2]]
            : [0, radius + labelOffset, 0]
        }
        scale={10}
        color={day ? "black" : "white"}
      >
        {name}
      </Text>
      <ChatBubble
        message={chatMessage}
        position={position || null}
        offset={labelOffset + 3}
      />
      <mesh position={position ? position : [0, radius, 0]}>
        <sphereGeometry args={[radius, 16, 16]} />
        <meshStandardMaterial color={"orange"} />
      </mesh>
    </>
  );
}

export function ClearCharacter() {
  return (
    <mesh position={[0, 3, 0]}>
      <sphereGeometry args={[3, 16, 16]} />
      <meshStandardMaterial color={"orange"} />
    </mesh>
  );
}

export function Character({
  charPath,
  rotationY = 0,
  position = null,
  isLocalPlayer = true,
  playerName = "undefined",
  chatMessage = "",
  controlsEnabled = true,
}: CharacterProps) {
  const [, getKeys] = useKeyboardControls();
  const virtualControls = useVirtualControlsStore();
  const [move, setMove] = useState(false);
  const [prevState, setPrevState] =
    useState<CharacterAnimationState>("idle");
  const previousPositionRef = useRef(position);
  const lastRemoteMovementCheck = useRef(Date.now());
  const remoteGroupRef = useRef<Group>(null);
  const remoteTargetPositionRef = useRef(new Vector3());
  const hasRemotePosition = Array.isArray(position);
  // const model = useGLTF(`models/${charPath}.glb`);
  const url = useMemo(() => resolveAvatarUrl(charPath), [charPath]);
  useEffect(() => {
    if (!url) return;
    console.log("[avatar] loading model", url);
  }, [url]);
  const original = useGLTF(url) as any;
  const model = useMemo(() => clone(original.scene), [original.scene]);
  const { actions } = useAnimations(original.animations, model);

  model.traverse((object: any) => {
    if (object.isObject3D) {
      object.castShadow = true;
      object.frustumCulled = false;
    }
  });

  useEffect(() => {
    if (!hasRemotePosition) return;
    remoteTargetPositionRef.current.set(position[0], position[1], position[2]);
    if (!remoteGroupRef.current) return;
    if (!remoteGroupRef.current.userData.ekzaHasInitialRemotePosition) {
      remoteGroupRef.current.position.copy(remoteTargetPositionRef.current);
      remoteGroupRef.current.userData.ekzaHasInitialRemotePosition = true;
    }
  }, [hasRemotePosition, position]);

  useFrame((_, frameDelta) => {
    if (isLocalPlayer) {
      // player controlled character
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
      const buttonPressed = forward || backward || left || right || jump;
      if (buttonPressed && prevState !== "walk") {
        setPrevState("walk");
        setMove(true);
      }

      if (!buttonPressed && prevState !== "idle") {
        setPrevState("idle");
        setMove(false);
      }
    } else {
      if (hasRemotePosition && remoteGroupRef.current) {
        const alpha = 1 - Math.exp(-REMOTE_POSITION_LERP_SPEED * frameDelta);
        remoteGroupRef.current.position.lerp(remoteTargetPositionRef.current, alpha);
      }

      // online surrounding player
      const movementCheckDelta = Date.now() - lastRemoteMovementCheck.current;
      if (movementCheckDelta > 50) {
        const previousPosition = previousPositionRef.current;
        const characterMoving =
          Array.isArray(position) &&
          Array.isArray(previousPosition) &&
          position.some((value, index) => value !== previousPosition[index]);
        if (characterMoving && !move) {
          setPrevState("walk");
          setMove(true);
        }

        if (!characterMoving && move) {
          setPrevState("idle");
          setMove(false);
        }
        previousPositionRef.current = position;
        lastRemoteMovementCheck.current = Date.now();
      }
    }
  });

  useEffect(() => {
    if (!url) return;
    console.log("[avatar] model source updated", url);
  }, [url]);

  useEffect(() => {
    if (actions.idle) {
      actions.idle.play();
    }
  }, []);

  useEffect(() => {
    if (actions.idle && actions.walk) {
      if (move && prevState === "walk") {
        actions.idle.fadeOut(0.2);
        actions.walk.play();
        actions.walk.reset().fadeIn(0.2);
      }

      if (!move && prevState === "idle") {
        actions.walk.fadeOut(0.2);
        actions.idle.reset().fadeIn(0.2);
      }
    }
  }, [move]);

  useEffect(() => {
    if (!url || !original?.scene) return;
    const animationCount = Array.isArray(original.animations)
      ? original.animations.length
      : 0;
    console.log("[avatar] model loaded", {
      url,
      animations: animationCount,
    });
  }, [original, url]);

  return (
    <>
      {!position ? (
        <>
          <PlayerName playerName={playerName} />
          <ChatBubble message={chatMessage} />
          <primitive rotation={[0, rotationY, 0]} object={model} />
        </>
      ) : (
        <group ref={remoteGroupRef}>
          <PlayerName playerName={playerName} />
          <ChatBubble message={chatMessage} />
          <primitive rotation={[0, rotationY, 0]} object={model} />
        </group>
      )}
    </>
  );
}
