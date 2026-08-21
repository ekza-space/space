import { useGLTF, useAnimations, useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useEffect, useRef, useState, useMemo } from "react";
import { Box3, Shape, Vector3, type Group, type Mesh } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils";
import { useVirtualControlsStore } from "./input/VirtualControlsContext";
import { ipfsGatewayUrl } from "../utils/ipfsGateway";
import { resolveAssetUrl } from "../assets/avatarAssets";
import { isDefaultAvatarUrl } from "../features/avatar/defaultAvatars";
import type { Vector3Tuple } from "../world/types";

const DEFAULT_TEXT_FONT_URL = ipfsGatewayUrl(
  "QmfR5nD3dZwZF9ZmSs9XJiLhzVA4p1FtuvPYJCQyjPCTqD"
);

// Every avatar is normalized to this world height (measured from its bounding
// box), so wildly different source models all stand the same height. avatarScale
// then grows/shrinks from that shared baseline. Labels are placed off the box
// and sized relative to body height, so names/speech scale with the avatar and
// always clear the head regardless of the source model or TARGET value.
const TARGET_AVATAR_HEIGHT = 1.0;
const NAME_GAP_FRAC = 0.45; // name gap above head, as a fraction of body height
const CHAT_GAP_FRAC = 1.1; // speech bubble gap above head
const LABEL_SCALE_FRAC = 0.5; // name / bubble text height, as a fraction of body height

type CharacterAnimationState = "idle" | "walk";

type PlayerNameProps = {
  playerName: string;
  position?: Vector3Tuple | null;
  font?: string;
  offset?: number;
  scale?: number;
};

type ChatBubbleProps = {
  message?: string;
  position?: Vector3Tuple | null;
  offset?: number;
  scale?: number;
  font?: string;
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
  chatScale?: number;
  nameScale?: number;
  chatOffset?: number;
  nameOffset?: number;
  avatarScale?: number;
  chatFont?: string;
  groundOffset?: number;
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

// Builds a centered rounded-rectangle shape for the label background.
function roundedRectShape(w: number, h: number, r: number): Shape {
  const radius = Math.min(r, w / 2, h / 2);
  const x = -w / 2;
  const y = -h / 2;
  const s = new Shape();
  s.moveTo(x + radius, y);
  s.lineTo(x + w - radius, y);
  s.quadraticCurveTo(x + w, y, x + w, y + radius);
  s.lineTo(x + w, y + h - radius);
  s.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  s.lineTo(x + radius, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  return s;
}

// Billboarded text on a rounded dark panel that auto-fits the text. Shared by
// both the nickname and the speech bubble so they look consistent.
function PanelText({
  text,
  position,
  offset,
  scale = 8,
  font = DEFAULT_TEXT_FONT_URL,
  panel = true,
}: {
  text?: string;
  position?: Vector3Tuple | null;
  offset: number;
  scale?: number;
  font?: string;
  panel?: boolean;
}) {
  const groupRef = useRef<Group>(null);
  // Local-space text extent (before the group's scale), measured on sync.
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  // Billboard the whole label (panel + text) toward the camera.
  useFrame(({ camera }) => {
    groupRef.current?.quaternion.copy(camera.quaternion);
  });

  // Reset the measured size when the text changes so the panel re-fits.
  useEffect(() => {
    setBox(null);
  }, [text]);

  if (!text) return null;

  const textPos: Vector3Tuple = position
    ? [position[0], position[1] + offset, position[2]]
    : [0, offset, 0];

  const PAD_X = 1.1;
  const PAD_Y = 0.75;
  const panelShape =
    panel && box && roundedRectShape(box.w + PAD_X * 2, box.h + PAD_Y * 2, 0.6);

  return (
    <group ref={groupRef} position={textPos} scale={scale}>
      {panelShape && (
        <mesh position={[0, 0, -0.05]} renderOrder={1}>
          <shapeGeometry args={[panelShape]} />
          <meshBasicMaterial
            color="#0a0f1a"
            transparent
            opacity={0.82}
            depthWrite={false}
          />
        </mesh>
      )}
      <Text
        font={font}
        fontSize={1}
        maxWidth={9}
        lineHeight={1.2}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
        color="#ffffff"
        outlineWidth={panel ? 0.015 : 0.08}
        outlineColor="#0a0f1a"
        renderOrder={2}
        onSync={(t: Mesh) => {
          t.geometry.computeBoundingBox();
          const bb = t.geometry.boundingBox;
          if (bb) {
            setBox({ w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y });
          }
        }}
      >
        {text}
      </Text>
    </group>
  );
}

function PlayerName({
  playerName,
  position,
  font = DEFAULT_TEXT_FONT_URL,
  offset = 8,
  scale = 10,
}: PlayerNameProps) {
  return (
    <PanelText
      text={playerName}
      position={position}
      offset={offset}
      scale={scale}
      font={font}
      panel={false}
    />
  );
}

function ChatBubble({
  message,
  position,
  offset = 11,
  scale = 8,
  font = DEFAULT_TEXT_FONT_URL,
}: ChatBubbleProps) {
  return (
    <PanelText
      text={message}
      position={position}
      offset={offset}
      scale={scale}
      font={font}
    />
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
  chatScale,
  nameScale,
  chatOffset,
  nameOffset,
  avatarScale = 1,
  chatFont,
  groundOffset = 0,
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
  // VRM 0.x (our bundled default avatars) faces +Z; the rest of this app's
  // models face -Z. Correct only those, so NFT/dev-override avatars are
  // untouched.
  const facingCorrection = useMemo(() => (isDefaultAvatarUrl(url) ? Math.PI : 0), [url]);
  const { actions } = useAnimations(original.animations, model);

  model.traverse((object: any) => {
    if (object.isObject3D) {
      object.castShadow = true;
      object.frustumCulled = false;
    }
  });

  // Bounding-box normalization: measure the raw model, then scale it so every
  // avatar shares TARGET_AVATAR_HEIGHT before avatarScale grows/shrinks it.
  // Labels are placed off the measured height, so names/speech clear the head
  // regardless of how the source model was authored.
  const { normScale, feetY } = useMemo(() => {
    // Ensure world matrices are current before measuring, or the box can be
    // computed from stale/identity transforms on a freshly cloned model.
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model);
    const h = box.max.y - box.min.y;
    return {
      normScale: h > 1e-4 ? TARGET_AVATAR_HEIGHT / h : 1,
      feetY: box.min.y,
    };
  }, [model]);
  const finalScale = normScale * avatarScale;
  const bodyHeight = TARGET_AVATAR_HEIGHT * avatarScale;
  // Seat the model so its feet rest at the collider's foot (groundOffset below
  // the physics body origin), regardless of where the raw model's origin sits.
  const modelY = -groundOffset - feetY * finalScale;
  // Head position relative to the body origin (labels are placed in body space).
  const headWorld = bodyHeight - groundOffset;
  const labelScale = LABEL_SCALE_FRAC * bodyHeight;
  const nameY = nameOffset ?? headWorld + NAME_GAP_FRAC * bodyHeight;
  const chatY = chatOffset ?? headWorld + CHAT_GAP_FRAC * bodyHeight;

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
          <PlayerName
            playerName={playerName}
            font={chatFont}
            offset={nameY}
            scale={nameScale ?? labelScale}
          />
          <ChatBubble
            message={chatMessage}
            scale={chatScale ?? labelScale}
            offset={chatY}
            font={chatFont}
          />
          <primitive
            rotation={[0, rotationY + facingCorrection, 0]}
            object={model}
            scale={finalScale}
            position={[0, modelY, 0]}
          />
        </>
      ) : (
        <group ref={remoteGroupRef}>
          <PlayerName
            playerName={playerName}
            font={chatFont}
            offset={nameY}
            scale={nameScale ?? labelScale}
          />
          <ChatBubble
            message={chatMessage}
            scale={chatScale ?? labelScale}
            offset={chatY}
            font={chatFont}
          />
          <primitive
            rotation={[0, rotationY + facingCorrection, 0]}
            object={model}
            scale={finalScale}
            position={[0, modelY, 0]}
          />
        </group>
      )}
    </>
  );
}
