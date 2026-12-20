import type { RemoteMotion } from "../world/types";
import { useVerifiedAvatar } from "../features/ekza/useVerifiedAvatar";
import { useFrame } from "@react-three/fiber";
import {
  AvatarModel,
  type AvatarModelProps,
} from "@ekza/avatar-renderer/model";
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
import { Shape, SkinnedMesh, Vector3, type Group, type Mesh, type Skeleton } from "three";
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
const NAME_GAP_FRAC = 0.45; // name gap above head, as a fraction of body height
const CHAT_GAP_FRAC = 1.1; // speech bubble gap above head
const LABEL_SCALE_FRAC = 0.5; // name / bubble text height, as a fraction of body height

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
  motion?: RemoteMotion;
  position?: Vector3Tuple | false;
  name?: string;
  radius?: number;
  chatMessage?: string;
};

type CharacterProps = {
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
  motion,
  name = "Undefined",
  radius = 2,
  chatMessage = "",
}: UserWrapperProps) {
  const ref = useRef<Group>(null);
  const remoteGroupRef = useRef<Group>(null);
  const remoteTargetPositionRef = useRef(new Vector3());
  const hasRemotePosition = Array.isArray(position);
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
      if (motion) remoteTargetPositionRef.current.fromArray(motion.position);
      remoteGroupRef.current.position.lerp(remoteTargetPositionRef.current, alpha);
    }
  });

  if (hasRemotePosition) {
    return (
      <group ref={remoteGroupRef}>
        <Text
          font={DEFAULT_TEXT_FONT_URL}
          ref={ref}
          position={[0, labelOffset, 0]}
          scale={10}
          color="white"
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
        color="white"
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

// AvatarModel first mounts a cloned glTF skeleton, then replaces it with
// the asynchronously parsed VRM. Only the VRM is disposed by the renderer.
// Capture the original instance before that swap. Its mesh data is shared.
function AvatarInstance(props: AvatarModelProps) {
  const root = useRef<Group>(null);
  useLayoutEffect(() => {
    const skeletons = new Set<Skeleton>();
    root.current?.traverse(node => {
      if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
    });
    return () => skeletons.forEach(skeleton => skeleton.dispose());
  }, [props.url]);

  return <group ref={root}><AvatarModel {...props} /></group>;
}

type AvatarLoadBoundaryState = { erroredOnce: boolean };
type AvatarLoadBoundaryProps = AvatarModelProps & {
  strictAvatar: boolean;
  onRenderError: (url: string) => void;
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

/**
 * A bad avatar (corrupt file, CORS failure, unreachable host — most likely
 * for a user-supplied custom VRM URL) must not take down the whole scene.
 * Legacy players retry once with the bundled default avatar. A strict Studio
 * preview reports failure without substituting a different approved model.
 * If the fallback also fails, it renders nothing rather
 * than crash (the outer SceneErrorBoundary is a last-resort net, not meant
 * to fire per-player).
 */
class AvatarLoadBoundary extends Component<
  AvatarLoadBoundaryProps,
  AvatarLoadBoundaryState
> {
  state: AvatarLoadBoundaryState = { erroredOnce: false };

  static getDerivedStateFromError(): AvatarLoadBoundaryState {
    return { erroredOnce: true };
  }

  componentDidCatch(error: Error) {
    console.error(
      this.props.strictAvatar ? "[avatar] published model could not be rendered" : "[avatar] failed to load avatar model, falling back to default",
      this.props.url,
      error
    );
    this.props.onRenderError(this.props.url);
  }

  componentDidUpdate(prevProps: AvatarLoadBoundaryProps) {
    if (prevProps.url !== this.props.url && this.state.erroredOnce) {
      this.setState({ erroredOnce: false });
    }
  }

  render(): ReactNode {
    const { strictAvatar, onRenderError: _onRenderError, children, ...modelProps } = this.props;
    if (this.state.erroredOnce) {
      const fallbackUrl = avatarFallbackUrl(strictAvatar, modelProps.url, resolveAvatarUrl(FALLBACK_DEFAULT_AVATAR.url));
      if (!fallbackUrl) return null;
      return <><AvatarInstance {...modelProps} url={fallbackUrl} />{children}</>;
    }
    return <><AvatarInstance {...modelProps} />{children}</>;
  }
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
    !(strictLocalAvatar && requestedAvatarPresentation.url === failedAvatarUrl);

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
      const nextState: PlayerAnimationState = Date.now() < walkingUntil.current ? "walk" : "idle";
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
          <group ref={facing}>
          <Suspense fallback={null}>
            <AvatarLoadBoundary
              key={url}
              strictAvatar={strictLocalAvatar}
              onRenderError={handleAvatarRenderError}
              url={url}
              avatarScale={normalizedInstanceScale}
              avatarHeightScale={normalizedHeightScale}
              groundOffset={groundOffset}
              animState={resolvedAnimationState}
              targetHeight={DEFAULT_WORLD_AVATAR_HEIGHT}
            >
              <AvatarReadyReporter url={url} onReady={handleAvatarReady} />
            </AvatarLoadBoundary>
          </Suspense>
          </group>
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
          <group ref={facing}>
          <Suspense fallback={null}>
            <AvatarLoadBoundary
              key={url}
              strictAvatar={strictLocalAvatar}
              onRenderError={handleAvatarRenderError}
              url={url}
              avatarScale={normalizedInstanceScale}
              avatarHeightScale={normalizedHeightScale}
              groundOffset={groundOffset}
              animState={resolvedAnimationState}
              targetHeight={DEFAULT_WORLD_AVATAR_HEIGHT}
            >
              <AvatarReadyReporter url={url} onReady={handleAvatarReady} />
            </AvatarLoadBoundary>
          </Suspense>
          </group>
        </group>
      )}
    </>
  );
}
