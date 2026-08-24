import { useGLTF, useAnimations, useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { Component, useEffect, useRef, useState, useMemo, type ReactNode } from "react";
import { Box3, Shape, Vector3, type Group, type Mesh } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils";
import { useVirtualControlsStore } from "./input/VirtualControlsContext";
import { ipfsGatewayUrl } from "../utils/ipfsGateway";
import { resolveAssetUrl } from "../assets/avatarAssets";
import { getDefaultAvatarUrl } from "../features/avatar/defaultAvatars";
import { detectVrmKind, useVrmEnhancement } from "../features/avatar/useVrmModel";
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

type AvatarModelProps = {
  url: string;
  rotationY: number;
  avatarScale: number;
  groundOffset: number;
  animState: CharacterAnimationState;
};

/**
 * Loads and renders one avatar instance. Handles both plain glTF/glb models
 * (NFT avatars, dev `?avatar=` overrides, ordinary assets) and VRM avatars:
 * every asset is first loaded through the existing useGLTF/SkeletonUtils
 * path (unchanged — this is what NFT/plain-glb avatars keep using for good),
 * then, if the parsed glTF turns out to carry the VRM 0.x extension, it is
 * progressively upgraded in the background to a full VRM instance (MToon
 * materials, humanoid, expressions, spring-bones) via useVrmEnhancement.
 * VRM 1.x assets are detected but rendered as plain glTF (this three.js
 * version's VRM library predates VRM 1.0 support).
 *
 * A fresh instance of this component is mounted per Character, so cloning
 * (SkeletonUtils.clone for plain models, an independent re-parse for VRM —
 * see useVrmModel.ts) always yields a scene graph/skeleton unique to this
 * instance, even when several players share the same avatar URL.
 */
function AvatarModel({
  url,
  rotationY,
  avatarScale,
  groundOffset,
  animState,
}: AvatarModelProps) {
  const original = useGLTF(url) as any;
  const vrmKind = useMemo(
    () => detectVrmKind(original?.parser?.json),
    [original]
  );
  const clonedScene = useMemo(() => clone(original.scene), [original.scene]);
  const vrm = useVrmEnhancement(url, vrmKind);
  const model = vrm?.scene ?? clonedScene;

  // VRM 0.x's front-facing convention is +Z; the rest of this app's models
  // (and VRM 1.x, which follows three.js convention) face -Z. This applies
  // uniformly to the plain clone shown while the VRM upgrade is pending and
  // to the upgraded vrm.scene once ready — both come from the same asset.
  const facingCorrection = vrmKind === "vrm0" ? Math.PI : 0;

  const { actions } = useAnimations(original.animations, model);

  useEffect(() => {
    model.traverse((object: any) => {
      if (object.isObject3D) {
        object.castShadow = true;
        object.frustumCulled = false;
      }
    });
  }, [model]);

  // Bounding-box normalization: measure the raw model, then scale it so
  // every avatar shares TARGET_AVATAR_HEIGHT before avatarScale grows/
  // shrinks it.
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
  // Seat the model so its feet rest at the collider's foot (groundOffset
  // below the physics body origin), regardless of where the raw model's
  // origin sits.
  const modelY = -groundOffset - feetY * finalScale;

  useEffect(() => {
    if (!url) return;
    console.log("[avatar] model loaded", {
      url,
      vrmKind,
      animations: Array.isArray(original.animations)
        ? original.animations.length
        : 0,
    });
  }, [url, vrmKind, original]);

  useEffect(() => {
    if (vrmKind !== "vrm1") return;
    console.warn(
      "[avatar] VRM 1.0 detected — rendering as plain glTF (no MToon/expressions/spring-bones at this three.js version)",
      url
    );
  }, [vrmKind, url]);

  useEffect(() => {
    if (actions.idle) {
      actions.idle.play();
    }
  }, [actions.idle]);

  useEffect(() => {
    if (actions.idle && actions.walk) {
      if (animState === "walk") {
        actions.idle.fadeOut(0.2);
        actions.walk.play();
        actions.walk.reset().fadeIn(0.2);
      } else {
        actions.walk.fadeOut(0.2);
        actions.idle.reset().fadeIn(0.2);
      }
    }
  }, [animState, actions.idle, actions.walk]);

  // Spring-bones/expressions/lookAt only exist on an upgraded VRM instance.
  useFrame((_, delta) => {
    vrm?.update(delta);
  });

  return (
    <primitive
      rotation={[0, rotationY + facingCorrection, 0]}
      object={model}
      scale={finalScale}
      position={[0, modelY, 0]}
    />
  );
}

type AvatarLoadBoundaryState = { erroredOnce: boolean };

/**
 * A bad avatar (corrupt file, CORS failure, unreachable host — most likely
 * for a user-supplied custom VRM URL) must not take down the whole scene.
 * This boundary catches a failed AvatarModel render and retries once with
 * the bundled default avatar; if even that fails, it renders nothing rather
 * than crash (the outer SceneErrorBoundary is a last-resort net, not meant
 * to fire per-player).
 */
class AvatarLoadBoundary extends Component<
  AvatarModelProps,
  AvatarLoadBoundaryState
> {
  state: AvatarLoadBoundaryState = { erroredOnce: false };

  static getDerivedStateFromError(): AvatarLoadBoundaryState {
    return { erroredOnce: true };
  }

  componentDidCatch(error: Error) {
    console.error(
      "[avatar] failed to load avatar model, falling back to default",
      this.props.url,
      error
    );
  }

  componentDidUpdate(prevProps: AvatarModelProps) {
    if (prevProps.url !== this.props.url && this.state.erroredOnce) {
      this.setState({ erroredOnce: false });
    }
  }

  render(): ReactNode {
    const fallbackUrl = getDefaultAvatarUrl();
    if (this.state.erroredOnce) {
      if (!fallbackUrl || this.props.url === fallbackUrl) return null;
      return <AvatarModel {...this.props} url={fallbackUrl} />;
    }
    return <AvatarModel {...this.props} />;
  }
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
  const url = useMemo(() => resolveAvatarUrl(charPath), [charPath]);
  useEffect(() => {
    if (!url) return;
    console.log("[avatar] loading model", url);
  }, [url]);

  // Labels are placed in body space, off a fixed target height, so
  // names/speech clear the head regardless of how the source model measures
  // (the actual model's bounding-box normalization happens per-instance in
  // AvatarModel, since it depends on the loaded mesh).
  const bodyHeight = TARGET_AVATAR_HEIGHT * avatarScale;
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
          <AvatarLoadBoundary
            url={url}
            rotationY={rotationY}
            avatarScale={avatarScale}
            groundOffset={groundOffset}
            animState={prevState}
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
          <AvatarLoadBoundary
            url={url}
            rotationY={rotationY}
            avatarScale={avatarScale}
            groundOffset={groundOffset}
            animState={prevState}
          />
        </group>
      )}
    </>
  );
}
