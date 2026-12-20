import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { OrbitControls } from "@react-three/drei";
import { useCallback, useEffect, useRef, useState } from "react";

import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput, useReleaseMovementInputOnHidden } from "../../utils/useReleaseMovementInputOnHidden";
import { useExperience } from "../../experiences/ExperienceHost";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import {
  getGrassInstanceBudget,
  SPACE_GRASS_CONFIG,
  SPACE_KEYBOARD_MAP,
} from "../../features/scenes/sceneConfig";
import { useRealtimeMovementPublisher } from "../../features/realtime/useRealtimeMovementPublisher";
import RoomObjects from "../../features/world-builder/RoomObjects";
import type { RealtimeSocket } from "../../realtime/protocol";
import type {
  RoomAssetInstance,
  RoomEnvironmentId,
  RoomTransformMode,
} from "../../features/world-builder/types";
import type {
  ChatBubbleState,
  RemoteClients,
  SceneConfig,
  Vector3Tuple,
} from "../../world/types";
import CosmoDust from "../3d/CosmoDust";
import { useSceneQuality } from "./SceneQuality";
import GrassField from "../3d/GrassField";
import { Player } from "../player";
import { Character, UserWrapper } from "../character";
import LabelTunePanel, {
  DEFAULT_LABEL_TUNE,
  type LabelTune,
} from "../dev/LabelTunePanel";
import { SceneFrame, type ReportScene } from "./SceneFrame";
import { PhysicsWorldViewport } from "../../engine/runtime";

const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = SPACE_GRASS_CONFIG.patchWidth / 2;
const SPACE_CAMERA_POSITION: [number, number, number] = [5, 3, 14];
const LINK_EXIT_STABILITY_FRAMES = 2;
const GAME_LABEL_RADIUS = 12;

type SpaceSceneProps = {
  reportScene: ReportScene;
  sceneConfig: SceneConfig;
  charName: string;
  charPath: string;
  avatarHeightScale?: number;
  socketClient: RealtimeSocket | null;
  clients: RemoteClients;
  chatBubbles: Record<string, ChatBubbleState>;
  localClientId?: string;
  presenceActive?: boolean;
  presenceEpoch?: number;
  controlsEnabled?: boolean;
  roomEnvironmentId: RoomEnvironmentId;
  roomObjects: RoomAssetInstance[];
  editingRoom: boolean;
  selectedRoomObjectId: string | null;
  roomTransformMode: RoomTransformMode;
  onSelectRoomObject: (id: string | null) => void;
  onUpdateRoomObject: (id: string, patch: Partial<RoomAssetInstance>) => void;
  onTransformObjectCommit?: () => void;
  onTransformObjectCommitStart?: () => void;
  onAvatarLoadingChange: (loading: boolean) => void;
  strictAvatar?: boolean;
  onAvatarReady?: (url: string) => void;
  onAvatarRenderError?: (url: string) => void;
};

const isInLinkZone = (
  playerPosition: Vector3Tuple,
  object: RoomAssetInstance
) => {
  const halfX = Math.abs(object.scale[0]) / 2;
  const halfY = Math.abs(object.scale[1]) / 2;
  const halfZ = Math.abs(object.scale[2]) / 2;
  const yTolerance = Math.max(2, halfY + 1.5);

  return (
    Math.abs(playerPosition[0] - object.position[0]) <= halfX &&
    Math.abs(playerPosition[2] - object.position[2]) <= halfZ &&
    Math.abs(playerPosition[1] - object.position[1]) <= yTolerance
  );
};

const openLink = (url: string, openInNewTab: boolean) => {
  if (!openInNewTab) {
    window.location.assign(url);
    return;
  }

  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (opened) {
    opened.focus();
    return;
  }

  // Do not navigate current tab when user opted for new tab.
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
};

/**
 * Link portals come from other users via room sync, so only web URLs are
 * honoured. `javascript:`, `data:`, `file:` and friends resolve to null.
 */
export const resolveLinkUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
};

export default function SpaceScene({
  reportScene,
  sceneConfig,
  charName,
  charPath,
  avatarHeightScale,
  socketClient,
  clients,
  chatBubbles,
  localClientId,
  presenceActive = false,
  presenceEpoch = 0,
  controlsEnabled = true,
  roomEnvironmentId,
  roomObjects,
  editingRoom,
  selectedRoomObjectId,
  roomTransformMode,
  onSelectRoomObject,
  onUpdateRoomObject,
  onTransformObjectCommitStart,
  onTransformObjectCommit,
  onAvatarLoadingChange,
  strictAvatar,
  onAvatarReady,
  onAvatarRenderError,
}: SpaceSceneProps) {
  const [isTransformingObject, setIsTransformingObject] = useState(false);
  const [nearbyGameId, setNearbyGameId] = useState<string | null>(null);
  const nearbyGameRef = useRef<string | null>(null);
  const [labelTune, setLabelTune] = useState<LabelTune>(DEFAULT_LABEL_TUNE);
  const virtualControls = useEngineInputStore();
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  useEffect(() => {
    if (!controlsEnabled) releaseMovementInput(virtualControls);
  }, [controlsEnabled, virtualControls]);
  const { active, instanceId, releaseId, close, run } = useExperience();
  const isolatedGame = run.status === "ready" && run.mode === "frame";
  useEffect(() => {
    if (!active) return;
    releaseMovementInput(virtualControls);
    return () => releaseMovementInput(virtualControls);
  }, [active, virtualControls]);
  useEffect(() => {
    const stillPlaced = roomObjects.some((object) =>
      object.kind === "experience" && object.id === instanceId && object.releaseId === releaseId);
    if (active && !stillPlaced) close();
  }, [active, instanceId, releaseId, roomObjects, close]);
  const mobileUi = useIsMobileUi();
  useReleaseMovementInputOnHidden(virtualControls);
  const grassInstances = getGrassInstanceBudget(mobileUi);
  const quality = useSceneQuality({
    mobileUi,
    grassLimit: roomEnvironmentId === "cosmic-grass" ? grassInstances : 0,
    paused: active,
    socket: socketClient,
    epoch: presenceEpoch,
    online: Boolean(presenceActive),
  });
  const publishMovement = useRealtimeMovementPublisher(
    presenceActive ? socketClient : null,
    presenceEpoch
  );

  useEffect(() => {
    if (!selectedRoomObjectId) {
      setIsTransformingObject(false);
      isTransformingObjectRef.current = false;
    }
  }, [selectedRoomObjectId]);

  const localChatMessage = localClientId
    ? chatBubbles[localClientId]?.message
    : undefined;
  const enteredLinkIdsRef = useRef<Set<string>>(new Set());
  const linkExitGraceFramesRef = useRef<Map<string, number>>(new Map());
  const isTransformingObjectRef = useRef(false);
  const setTransformingObject = useCallback((value: boolean) => {
    isTransformingObjectRef.current = value;
    setIsTransformingObject(value);
  }, []);

  const handleDeselectObject = useCallback(() => {
    setTransformingObject(false);
    onSelectRoomObject(null);
  }, [onSelectRoomObject, setTransformingObject]);

  const handleSelectObject = useCallback(
    (id: string | null) => {
      setTransformingObject(false);
      onSelectRoomObject(id);
    },
    [onSelectRoomObject, setTransformingObject]
  );

  useEffect(() => {
    const onPointerUp = () => {
      if (!isTransformingObjectRef.current) return;
      setTransformingObject(false);
    };

    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [setTransformingObject]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (active) return;
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      const activeTag = target?.tagName?.toLowerCase();
      if (
        activeTag === "input" ||
        activeTag === "textarea" ||
        target?.isContentEditable
      ) {
        return;
      }
      handleDeselectObject();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleDeselectObject, active]);

  const handleLocalPlayerPosition = (position: Vector3Tuple) => {
    if (active) return;
    const activeLinkIds = new Set<string>();
    let nearestGame: string | null = null;
    let nearestDistance = GAME_LABEL_RADIUS;

    for (const object of roomObjects) {
      if (object.kind === "experience" && !editingRoom) {
        const distance = Math.hypot(
          position[0] - object.position[0],
          position[1] - object.position[1],
          position[2] - object.position[2],
        );
        if (distance < nearestDistance) {
          nearestGame = object.id;
          nearestDistance = distance;
        }
      }
      if (object.kind !== "link" || !object.linkUrl) continue;
      const wasInside = enteredLinkIdsRef.current.has(object.id);

      if (!isInLinkZone(position, object)) continue;
      activeLinkIds.add(object.id);
      linkExitGraceFramesRef.current.delete(object.id);

      if (wasInside) continue;

      const url = resolveLinkUrl(object.linkUrl);
      if (!url) {
        enteredLinkIdsRef.current.add(object.id);
        continue;
      }

      const shouldOpenInNewTab =
        object.openInNewTab === undefined ? true : object.openInNewTab;
      openLink(url, shouldOpenInNewTab);
      enteredLinkIdsRef.current.add(object.id);
    }

    if (nearbyGameRef.current !== nearestGame) {
      nearbyGameRef.current = nearestGame;
      setNearbyGameId(nearestGame);
    }

    const previousIds = enteredLinkIdsRef.current;
    for (const id of [...previousIds]) {
      if (activeLinkIds.has(id)) {
        linkExitGraceFramesRef.current.delete(id);
        continue;
      }

      const exitFrames = linkExitGraceFramesRef.current.get(id) ?? 0;
      if (exitFrames < LINK_EXIT_STABILITY_FRAMES - 1) {
        linkExitGraceFramesRef.current.set(id, exitFrames + 1);
        continue;
      }

      if (!activeLinkIds.has(id)) previousIds.delete(id);
      linkExitGraceFramesRef.current.delete(id);
    }
  };

  return (
    <>
      {!active && <LabelTunePanel tune={labelTune} setTune={setLabelTune} />}
      {quality.overlay}
      <PhysicsWorldViewport
        keyboardMap={SPACE_KEYBOARD_MAP}
        canvasProps={{
          dpr: [1, quality.dpr],
          camera: {
            position: SPACE_CAMERA_POSITION,
            near: 0.1,
            far: 1000,
            fov: 75,
          },
          style: { backgroundColor: sceneConfig.background, visibility: isolatedGame ? "hidden" : "visible" },
          frameloop: hidden || isolatedGame ? "never" : "always",
        }}
        physicsProps={{ gravity: [0, -15, 0], paused: hidden || isolatedGame }}
        canvasChildren={
          <>
            {roomEnvironmentId !== "studio-grid" && <CosmoDust count={quality.stars} />}
            <ambientLight castShadow intensity={0.5} />
            <directionalLight
              castShadow
              intensity={3}
              color="white"
              position={[0, 1, 0]}
            />
            <OrbitControls makeDefault enabled={!active && !isTransformingObject} />
          </>
        }
      >
        {/* fallback floor matches grass patch size */}
        <RigidBody
          type="fixed"
          colliders={false}
          position={[
            SPACE_GRASS_CONFIG.position[0],
            SPACE_GRASS_CONFIG.position[1] -
              FALLBACK_GROUND_HALF_HEIGHT -
              0.05,
            SPACE_GRASS_CONFIG.position[2],
          ]}
        >
          <CuboidCollider
            args={[
              FALLBACK_GROUND_SIZE,
              FALLBACK_GROUND_HALF_HEIGHT,
              FALLBACK_GROUND_SIZE,
            ]}
          />
        </RigidBody>
        {roomEnvironmentId === "cosmic-grass" && (
          <GrassField
            instances={grassInstances}
            visibleInstances={quality.grass}
            patchWidth={SPACE_GRASS_CONFIG.patchWidth}
            terrainAmplitude={SPACE_GRASS_CONFIG.terrainAmplitude}
            terrainMinY={SPACE_GRASS_CONFIG.terrainMinY}
            position={SPACE_GRASS_CONFIG.position}
            windStrength={SPACE_GRASS_CONFIG.windStrength}
            windFrequency={SPACE_GRASS_CONFIG.windFrequency}
            gustAmplitude={SPACE_GRASS_CONFIG.gustAmplitude}
          />
        )}

        {roomEnvironmentId === "studio-grid" && (
          <>
            <gridHelper args={[80, 80, "#38bdf8", "#1e293b"]} />
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, -1.69, 0]}
              receiveShadow
            >
              <planeGeometry args={[80, 80]} />
              <meshStandardMaterial color="#020617" />
            </mesh>
          </>
        )}

        <RoomObjects
          editing={editingRoom}
          nearbyGameId={nearbyGameId}
          objects={roomObjects}
          selectedObjectId={selectedRoomObjectId}
          transformMode={roomTransformMode}
          onSelectObject={handleSelectObject}
          onUpdateObject={onUpdateRoomObject}
          onTransformInteractionStart={() => setTransformingObject(true)}
          onTransformInteractionEnd={() => setTransformingObject(false)}
          isTransforming={isTransformingObject}
          onTransformStart={onTransformObjectCommitStart}
          onTransformEnd={() => setTransformingObject(false)}
          onTransformCommit={onTransformObjectCommit}
        />

        {quality.monitor}
        <Player
          charName={charName}
          charPath={charPath}
          avatarHeightScale={avatarHeightScale}
          chatMessage={labelTune.chatText || localChatMessage}
          controlsEnabled={controlsEnabled}
          onPosition={handleLocalPlayerPosition}
          onMovement={publishMovement}
          avatarScale={labelTune.avatarScale}
          nameOffset={labelTune.nameOff}
          nameScale={labelTune.nameScale}
          chatOffset={labelTune.chatOff}
          chatScale={labelTune.chatScale}
          onAvatarLoadingChange={onAvatarLoadingChange}
          strictAvatar={strictAvatar}
          onAvatarReady={onAvatarReady}
          onAvatarRenderError={onAvatarRenderError}
        />

        <SceneFrame report={reportScene} />

        {clients &&
          Object.keys(clients)
            .filter((clientKey) => clientKey !== localClientId)
            .map((client) => {
              const {
                position,
                avatar,
                avatarHeightScale: remoteAvatarHeightScale,
                nickname,
                motion,
              } = clients[client];
              if (!position) return null;
              const chatMessage = chatBubbles[client]?.message;
              return avatar && nickname ? (
                <Character
                  key={client}
                  charPath={avatar}
                  avatarHeightScale={remoteAvatarHeightScale}
                  avatarScale={labelTune.avatarScale}
                  motion={motion}
                  position={position}
                  playerName={nickname}
                  isLocalPlayer={false}
                  chatMessage={chatMessage}
                  nameOffset={labelTune.nameOff}
                  nameScale={labelTune.nameScale}
                  chatOffset={labelTune.chatOff}
                  chatScale={labelTune.chatScale}
                  groundOffset={1.25}
                />
              ) : (
                <UserWrapper
                  key={client}
                  position={position}
                  motion={motion}
                  name={nickname || "Undefined"}
                  chatMessage={chatMessage}
                />
              );
            })}
      </PhysicsWorldViewport>
    </>
  );
}
