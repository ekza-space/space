import { useGLTF, useAnimations, useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useEffect, useRef, useState, useMemo } from "react";
import { clone } from "three/examples/jsm/utils/SkeletonUtils";
import { useVirtualControlsStore } from "./input/VirtualControlsContext";
import { getIpfsGateway, ipfsGatewayUrl } from "../utils/ipfsGateway";

const DEFAULT_TEXT_FONT_URL = ipfsGatewayUrl(
  "QmfR5nD3dZwZF9ZmSs9XJiLhzVA4p1FtuvPYJCQyjPCTqD"
);

const stripIpfsPrefix = (value) => {
  let next = value;
  if (next.startsWith("ipfs://")) {
    next = next.slice("ipfs://".length);
  }
  if (next.startsWith("/")) {
    next = next.slice(1);
  }
  if (next.startsWith("ipfs/")) {
    next = next.slice("ipfs/".length);
  }
  if (next.startsWith("/")) {
    next = next.slice(1);
  }
  return next;
};

const resolveAvatarUrl = (path) => {
  if (!path || typeof path !== "string") return "";
  const trimmed = path.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("ar://")) {
    return `https://arweave.net/${trimmed.slice("ar://".length)}`;
  }
  const ipfsPath = stripIpfsPrefix(trimmed);
  return `${getIpfsGateway()}${ipfsPath}`;
};

function PlayerName({ playerName, position }) {
  const ref = useRef();
  let day = Boolean(localStorage.getItem("day") === "true");

  useFrame(({ camera }) => {
    ref.current.quaternion.copy(camera.quaternion);
  });

  let textPos = [0, 8, 0];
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

function ChatBubble({ message, position, offset = 11 }) {
  const ref = useRef();
  let day = Boolean(localStorage.getItem("day") === "true");

  useFrame(({ camera }) => {
    if (ref.current) {
      ref.current.quaternion.copy(camera.quaternion);
    }
  });

  if (!message) return null;

  const textPos = position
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
}) {
  const ref = useRef();
  let day = Boolean(localStorage.getItem("day") === "true");
  const labelOffset = radius + 1;

  useFrame(({ camera }) => {
    ref.current.quaternion.copy(camera.quaternion);
  });

  day = false;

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
        position={position}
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
}) {
  const [, getKeys] = useKeyboardControls();
  const virtualControls = useVirtualControlsStore();
  const [move, setMove] = useState(false);
  const [prevState, setPrevState] = useState("idle");
  const previousPositionRef = useRef(position);
  const lastRemoteMovementCheck = useRef(Date.now());
  // const model = useGLTF(`models/${charPath}.glb`);
  const url = useMemo(() => resolveAvatarUrl(charPath), [charPath]);
  useEffect(() => {
    if (!url) return;
    console.log("[avatar] loading model", url);
  }, [url]);
  const original = useGLTF(url);
  const model = useMemo(() => clone(original.scene), [original.scene]);
  const { actions } = useAnimations(original.animations, model);

  model.traverse((object) => {
    if (object.isObject3D) {
      object.castShadow = true;
      object.frustumCulled = false;
    }
  });

  useFrame(() => {
    if (isLocalPlayer) {
      // player controlled character
      const keyboard = controlsEnabled
        ? getKeys()
        : { forward: false, backward: false, left: false, right: false, jump: false };
      const virtual = controlsEnabled
        ? virtualControls.get()
        : { forward: false, backward: false, left: false, right: false, jump: false };
      const forward = Boolean(keyboard.forward || virtual.forward);
      const backward = Boolean(keyboard.backward || virtual.backward);
      const left = Boolean(keyboard.left || virtual.left);
      const right = Boolean(keyboard.right || virtual.right);
      const jump = Boolean(keyboard.jump || virtual.jump);
      let buttonPressed = forward || backward || left || right || jump;
      if (buttonPressed && prevState !== "walk") {
        setPrevState("walk");
        setMove(true);
      }

      if (!buttonPressed && prevState !== "idle") {
        setPrevState("idle");
        setMove(false);
      }
    } else {
      // online surrounding player
      let delta = Date.now() - lastRemoteMovementCheck.current;
      if (delta > 50) {
        const previousPosition = previousPositionRef.current;
        let characterMoving =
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
      if (move && prevState == "walk") {
        actions.idle.fadeOut(0.2);
        actions.walk.play();
        actions.walk.reset().fadeIn(0.2);
      }

      if (!move && prevState == "idle") {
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
      <PlayerName playerName={playerName} position={position} />
      <ChatBubble message={chatMessage} position={position} />
      {!position ? (
        <primitive rotation={[0, rotationY, 0]} object={model} />
      ) : (
        <primitive
          rotation={[0, rotationY, 0]}
          object={model}
          position={position}
        />
      )}
    </>
  );
}
