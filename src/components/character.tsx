import type { RemoteMotion } from "../world/types";
import { useVerifiedAvatar } from "../features/ekza/useVerifiedAvatar";
import { useFrame } from "@react-three/fiber";
import { AvatarInstance } from "../features/avatar/AvatarInstance";
import { Text } from "@react-three/drei";
import {
  Component,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Shape, Vector3, type Group, type Mesh } from "three";
import bundledLabelFont from "../fonts/Audiowide/Audiowide-Regular.ttf?url";
import { resolveAssetUrl } from "../assets/avatarAssets";
import { FALLBACK_DEFAULT_AVATAR } from "../features/avatar/defaultAvatars";
import { avatarFallbackUrl } from "../features/profile/studioAvatarPresentation";
import type {
  PlayerAnimationState,
  Vector3Tuple,
} from "../engine/types";
import {
  DEFAULT_WORLD_AVATAR_HEIGHT,
  normalizeAvatarHeightScale,
  normalizeAvatarInstanceScale,
  resolveAvatarWorldHeight,
} from "../engine/avatar";

// Keep player labels available on a local rehearsal without an IPFS request.
const DEFAULT_TEXT_FONT_URL = bundledLabelFont;

// The shared renderer equalizes raw model bounds. Core supplies the world
// baseline and composes stable model height with temporary instance scale.
const NAME_GAP_FRAC = 0.18; // keep the label close to its avatar in crowded rooms
const CHAT_GAP_FRAC = 0.74; // speech bubble gap above head
const LABEL_SCALE_FRAC = 0.5;
const CHAT_SCALE_FRAC = 0.115;
const CHAT_FONT_PX = 15;

type PlayerNameProps = {
  onProfile?: () => void;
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
  onProfile?: () => void;
  motion?: RemoteMotion;
  position?: Vector3Tuple | false;
  name?: string;
  radius?: number;
  chatMessage?: string;
};

type CharacterProps = {
  onProfile?: () => void;
  charPath: string;
  rotationY?: number;
  rotationRef?: { readonly current: number };
  motion?: RemoteMotion;
  position?: Vector3Tuple | null;
  isLocalPlayer?: boolean;
  animationState?: PlayerAnimationState;
  playerName?: string;
  chatMessage?: string;
  chatScale?: number;
  nameScale?: number;
  chatOffset?: number;
  nameOffset?: number;
  avatarHeightScale?: number;
  avatarScale?: number;
  chatFont?: string;
  groundOffset?: number;
  onAvatarLoadingChange?: (loading: boolean) => void;
  strictAvatar?: boolean;
  onAvatarReady?: (url: string) => void;
  onAvatarRenderError?: (url: string) => void;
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
  scale = 0.45,
  font = DEFAULT_TEXT_FONT_URL,
  panel = true,
  onProfile,
}: {
  text?: string;
  position?: Vector3Tuple | null;
  offset: number;
  scale?: number;
  font?: string;
  panel?: boolean;
  onProfile?: () => void;
}) {
  const groupRef = useRef<Group>(null);
  // Local-space text extent (before the group's scale), measured on sync.
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  // Cap apparent size when another player walks between us and the camera.
  const eye = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const group = groupRef.current;
    if (!group) return;
    group.quaternion.copy(camera.quaternion);
    // A newly mounted bubble has not been through the renderer's matrix update yet.
    if (panel) group.updateWorldMatrix(true, false);
    const depth = -eye.setFromMatrixPosition(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    group.visible = depth > 0.5;
    if (!group.visible) return;
    // Keep speech compact in CSS pixels across viewports, FOV changes and camera zoom.
    const focalPx = 0.5 * size.height * camera.projectionMatrix.elements[5];
    const limit = panel ? Math.min(0.038, CHAT_FONT_PX / focalPx) : 0.035;
    group.scale.setScalar(Math.min(scale, depth * limit));
  });

  // Reset the measured size when the text changes so the panel re-fits.
  useEffect(() => {
    setBox(null);
  }, [text]);

  if (!text) return null;

  const textPos: Vector3Tuple = position
    ? [position[0], position[1] + offset, position[2]]
    : [0, offset, 0];

  const PAD_X = 0.85;
  const PAD_Y = 0.56;
  const panelShape =
    panel && box && roundedRectShape(box.w + PAD_X * 2, box.h + PAD_Y * 2, 0.6);

  return (
    <group ref={groupRef} position={textPos} scale={panel ? 0 : scale}
      onClick={onProfile ? event => {
        if (event.delta > 5) return;
        event.stopPropagation();
        onProfile();
      } : undefined}>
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
        // Audiowide has no Cyrillic. Keep mixed names and speech local too.
        font={font === DEFAULT_TEXT_FONT_URL && /\p{Script=Cyrillic}/u.test(text)
          ? "/fonts/NotoSans/NotoSans-Bold.ttf"
          : font}
        fontSize={1}
        maxWidth={9}
        overflowWrap="break-word"
        lineHeight={1.2}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
        color="#ffffff"
        outlineWidth={panel ? 0.015 : 0.08}
        outlineColor="#0a0f1a"
        renderOrder={2}
        onSync={(t: Mesh) => {
          if (!panel) return;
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
  onProfile,
  playerName,
  position,
  font = DEFAULT_TEXT_FONT_URL,
  offset = 8,
  scale = 0.45,
}: PlayerNameProps) {
  return (
    <PanelText
      text={playerName}
      onProfile={onProfile}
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
  scale = 0.45,
  font = DEFAULT_TEXT_FONT_URL,
}: ChatBubbleProps) {
  // Show a compact excerpt above the player. Chat retains the full message.
  const excerpt = useMemo(() => {
    if (!message) return;
    const letters = Array.from(message.replace(/\s+/g, " ").trim());
    return letters.length > 32 ? letters.slice(0, 31).join("") + "…" : letters.join("");
  }, [message]);
  return (
    <PanelText
      text={excerpt}
      position={position}
      offset={offset}
      scale={scale}
      font={font}
    />
  );
}

export function UserWrapper({
  onProfile,
  position = false,
  motion,
  name = "Undefined",
  radius = 2,
  chatMessage = "",
}: UserWrapperProps) {
  const group = useRef<Group>(null);
  const target = useMemo(() => new Vector3(), []);

  useLayoutEffect(() => {
    if (!position || !group.current) return;
    target.fromArray(position);
    group.current.position.copy(target);
  }, [position, target]);

  useFrame((_, delta) => {
    if (!motion || !group.current) return;
    target.fromArray(motion.position);
    group.current.position.lerp(target, 1 - Math.exp(-REMOTE_POSITION_LERP_SPEED * delta));
  });

  // A fallback pose is already at the center of the Rapier ball.
  return (
    <group ref={group}>
      <PlayerName onProfile={onProfile} playerName={name} offset={radius + 0.7} />
      <ChatBubble message={chatMessage} offset={radius + 2.15} scale={0.38} />
      <mesh>
        <sphereGeometry args={[radius, 16, 16]} />
        <meshStandardMaterial color="orange" />
      </mesh>
    </group>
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

type AvatarLoadBoundaryProps = {
  url: string;
  fallback: ReactNode;
  onRenderError?: (url: string) => void;
  children: ReactNode;
};

function AvatarReadyReporter({
  url,
  onReady,
}: {
  url: string;
  onReady: (url: string) => void;
}) {
  // This component lives inside the model's Suspense boundary. Its effect can
  // only run after that boundary reveals the primary subtree, which makes it
  // a reliable "the avatar reached the scene" signal.
  useEffect(() => {
    onReady(url);
  }, [onReady, url]);
  return null;
}

// Key by the requested model. A failure in a boundary's own fallback would
// otherwise escape to the entire scene, so the backup GLB has its own boundary.
class AvatarLoadBoundary extends Component<AvatarLoadBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn("[avatar] could not render model", error.message);
    this.props.onRenderError?.(this.props.url);
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// No downloads or changes to the player's collider while either GLB loads.
function BackupAvatar({ height, groundOffset }: { height: number; groundOffset: number }) {
  return (
    <group position={[0, -groundOffset, 0]} scale={height}>
      <mesh position={[0, 0.34, 0]}>
        <capsuleGeometry args={[0.17, 0.34, 4, 12]} />
        <meshStandardMaterial color="#22d3ee" />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#e0f2fe" />
      </mesh>
      <mesh position={[0, 0.8, 0.09]} scale={[1, 0.55, 0.75]}>
        <sphereGeometry args={[0.18, 16, 8]} />
        <meshStandardMaterial color="#102346" />
      </mesh>
    </group>
  );
}

export function Character({
  charPath,
  rotationY = 0,
  rotationRef,
  motion,
  position = null,
  isLocalPlayer = true,
  animationState = "idle",
  playerName = "undefined",
  onProfile,
  chatMessage = "",
  chatScale,
  nameScale,
  chatOffset,
  nameOffset,
  avatarHeightScale,
  avatarScale = 1,
  chatFont,
  groundOffset = 0,
  onAvatarLoadingChange,
  strictAvatar = false,
  onAvatarReady,
  onAvatarRenderError,
}: CharacterProps) {
  const verifiedPath = useVerifiedAvatar(charPath);
  const [remoteAnimationState, setRemoteAnimationState] =
    useState<PlayerAnimationState>("idle");
  const [readyAvatarUrl, setReadyAvatarUrl] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const strictLocalAvatar = strictAvatar && isLocalPlayer;
  const handleAvatarReady = useCallback((readyUrl: string) => {
    setReadyAvatarUrl(readyUrl);
    if (isLocalPlayer) onAvatarReady?.(readyUrl);
  }, [isLocalPlayer, onAvatarReady]);
  const handleAvatarRenderError = useCallback((failedUrl: string) => {
    setFailedAvatarUrl(failedUrl);
    if (isLocalPlayer) onAvatarRenderError?.(failedUrl);
  }, [isLocalPlayer, onAvatarRenderError]);
  const facing = useRef<Group>(null);
  const previousPositionRef = useRef(position);
  const walkingUntil = useRef(0);
  const lastRemoteMovementCheck = useRef(Date.now());
  const remoteGroupRef = useRef<Group>(null);
  const remoteTargetPositionRef = useRef(new Vector3());
  const hasRemotePosition = Array.isArray(position);
  const requestedAvatarPresentation = useMemo(
    () => ({
      url: resolveAvatarUrl(verifiedPath),
      heightScale:
        avatarHeightScale === undefined
          ? undefined
          : normalizeAvatarHeightScale(avatarHeightScale),
      instanceScale: normalizeAvatarInstanceScale(avatarScale),
    }),
    [avatarHeightScale, avatarScale, verifiedPath]
  );
  // Loading a new GLB suspends. Keep the already-mounted avatar presentation
  // committed while React prepares the next one, then swap them atomically.
  const deferredPresentation = useDeferredValue(requestedAvatarPresentation);
  const avatarPresentation = strictLocalAvatar ? requestedAvatarPresentation : deferredPresentation;
  const {
    url,
    heightScale: normalizedHeightScale,
    instanceScale: normalizedInstanceScale,
  } = avatarPresentation;
  useEffect(() => {
    if (!url) return;
    console.log("[avatar] loading model", url);
  }, [url]);

  // Labels track host-known height overrides and temporary instance scale.
  // A GLB-only embedded hint is resolved inside the renderer, where the raw
  // model metadata is available without making Core parse the asset twice.
  const bodyHeight = resolveAvatarWorldHeight({
    avatarHeightScale: normalizedHeightScale ?? 1,
    instanceScale: normalizedInstanceScale,
  });
  // Head position relative to the body origin (labels are placed in body space).
  const headWorld = bodyHeight - groundOffset;
  const labelScale = LABEL_SCALE_FRAC * bodyHeight;
  const nameY = nameOffset ?? headWorld + NAME_GAP_FRAC * bodyHeight;
  const chatY = chatOffset ?? headWorld + CHAT_GAP_FRAC * bodyHeight;
  const avatarLoading =
    Boolean(requestedAvatarPresentation.url) &&
    requestedAvatarPresentation.url !== readyAvatarUrl &&
    requestedAvatarPresentation.url !== failedAvatarUrl;

  useEffect(() => {
    if (!onAvatarLoadingChange || !isLocalPlayer) return undefined;
    onAvatarLoadingChange(avatarLoading);
    return () => onAvatarLoadingChange(false);
  }, [avatarLoading, isLocalPlayer, onAvatarLoadingChange]);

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
    if (facing.current) facing.current.rotation.y = rotationRef?.current ?? motion?.rotation ?? rotationY;
    if (isLocalPlayer) return;

    if (hasRemotePosition && remoteGroupRef.current) {
      const alpha = 1 - Math.exp(-REMOTE_POSITION_LERP_SPEED * frameDelta);
      if (motion) remoteTargetPositionRef.current.fromArray(motion.position);
      remoteGroupRef.current.position.lerp(remoteTargetPositionRef.current, alpha);
    }

    // Remote presentation derives animation from network position snapshots;
    // local presentation receives it directly from PlayerController.
    const movementCheckDelta = Date.now() - lastRemoteMovementCheck.current;
    if (movementCheckDelta > 50) {
      const current = motion?.position ?? position;
      const previousPosition = previousPositionRef.current;
      const characterMoving =
        Array.isArray(current) &&
        Array.isArray(previousPosition) &&
        current.some((value, index) => value !== previousPosition[index]);
      if (characterMoving) walkingUntil.current = Date.now() + 140;
      const nextState: PlayerAnimationState = Date.now() >= walkingUntil.current
        ? "idle" : motion?.sprint ? "run" : "walk";
      if (nextState !== remoteAnimationState) {
        setRemoteAnimationState(nextState);
      }
      previousPositionRef.current = current;
      lastRemoteMovementCheck.current = Date.now();
    }
  });

  const resolvedAnimationState = isLocalPlayer
    ? animationState
    : remoteAnimationState;

  const model = {
    avatarScale: normalizedInstanceScale,
    avatarHeightScale: normalizedHeightScale,
    groundOffset,
    animState: resolvedAnimationState,
    targetHeight: DEFAULT_WORLD_AVATAR_HEIGHT,
  };
  const placeholder = strictLocalAvatar ? null : <BackupAvatar height={bodyHeight} groundOffset={groundOffset} />;
  const fallbackUrl = avatarFallbackUrl(strictLocalAvatar, url, resolveAvatarUrl(FALLBACK_DEFAULT_AVATAR.url));
  const fallback = fallbackUrl ? (
    <AvatarLoadBoundary key={fallbackUrl} url={fallbackUrl} fallback={placeholder}>
      <AvatarInstance {...model} url={fallbackUrl} />
    </AvatarLoadBoundary>
  ) : placeholder;
  const character = (
    <>
      <PlayerName onProfile={onProfile} playerName={playerName} font={chatFont} offset={nameY} scale={nameScale ?? labelScale} />
      <ChatBubble message={chatMessage} font={chatFont} offset={chatY} scale={chatScale ?? CHAT_SCALE_FRAC * bodyHeight} />
      <group ref={facing}>
        <Suspense fallback={placeholder}>
          {url ? (
            <AvatarLoadBoundary key={url} url={url} fallback={fallback} onRenderError={handleAvatarRenderError}>
              <AvatarInstance {...model} url={url} />
              <AvatarReadyReporter url={url} onReady={handleAvatarReady} />
            </AvatarLoadBoundary>
          ) : placeholder}
        </Suspense>
      </group>
    </>
  );
  return position ? <group ref={remoteGroupRef}>{character}</group> : character;
}
