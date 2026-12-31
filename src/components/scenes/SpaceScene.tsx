import { tr } from "../../i18n";
import { CuboidCollider, RigidBody, useRapier } from "@react-three/rapier";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { RoomLevel } from "../../features/world-builder/level";
import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { resolveAvatarWorldHeight } from "../../engine/avatar";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput, useReleaseMovementInputOnHidden } from "../../utils/useReleaseMovementInputOnHidden";
import { useExperience } from "../../experiences/ExperienceHost";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import {
  getGrassInstanceBudget,
  SPACE_GRASS_CONFIG,
  SPACE_KEYBOARD_MAP,
} from "../../features/scenes/sceneConfig";
import { type PlayerPoseCallback, useRealtimeMovementPublisher } from "../../features/realtime/useRealtimeMovementPublisher";
import RoomObjects from "../../features/world-builder/RoomObjects";
import type { RealtimeSocket } from "../../realtime/protocol";
import type {
  RoomAssetInstance,
  RoomEnvironmentId,
  RoomTransformMode,
} from "../../features/world-builder/types";
import type {
  ChatBubbleState,
  RemoteClient,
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
import { PortalPrompt, type Portal } from "./PortalPrompt";
import { resolveLinkUrl } from "../../features/scenes/portal";
import { SceneFrame, type ReportScene } from "./SceneFrame";
import { PhysicsWorldViewport } from "../../engine/runtime";

import type { HallSession } from "../../features/portal-hall/navigation";
const HallScene = lazy(() => import("../../features/portal-hall/HallScene"));

const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = SPACE_GRASS_CONFIG.patchWidth / 2;
// Frame the social avatar around the torso so portrait room controls clear the head.
const SHORT_GRASS = { width: 0.075, height: 0.14, joints: 3 };
const SOCIAL_CAMERA_TARGET: Vector3Tuple = [0, 3, 0];
const SPACE_CAMERA_POSITION: Vector3Tuple = [5, 6, 15];
const LINK_EXIT_STABILITY_FRAMES = 2;
const GAME_LABEL_RADIUS = 12;

type SpaceSceneProps = {
  hall?: HallSession;
  hallGuide?: { onTalk: () => void; speech?: string; hidden: boolean };
  worldKey?: string;
  workshop?: React.ReactNode | ((publish: PlayerPoseCallback) => React.ReactNode);
  roomId?: string;
  level?: RoomLevel;
  hasRoomSnapshot: boolean;
  reportScene: ReportScene | undefined;
  sceneConfig: SceneConfig;
  charName: string;
  charPath: string;
  avatarHeightScale?: number;
  socketClient: RealtimeSocket | null;
  clients: RemoteClients;
  chatBubbles: Record<string, ChatBubbleState>;
  localClientId?: string;
  onProfile?: (id: string) => void;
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

function LevelColliders({ blocks }: Pick<RoomLevel, "blocks">) {
  const { rapier } = useRapier();
  // The controller applies horizontal velocity every tick. Averaging the
  // avatar's friction with the wall's can pin a jumping player to the step.
  return (
    <RigidBody type="fixed" colliders={false}>
      {blocks.map(block => (
        <CuboidCollider
          key={block.id}
          friction={0}
          frictionCombineRule={rapier.CoefficientCombineRule.Min}
          args={block.halfSize}
          position={block.position}
          rotation={block.rotation}
        />
      ))}
    </RigidBody>
  );
}

// Several guests may arrive on the same spot. Avoid drawing an extra
// body and name through the local player until the two move apart.
function HallVisitor({ hall, peer, children }: {
  hall: HallSession; peer: RemoteClient; children: React.ReactNode;
}) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const p = peer.motion?.position ?? peer.position;
    if (!group.current || !p) return;
    const [x, y, z] = hall.position;
    group.current.visible = Math.abs(y - p[1]) > 2 || (p[0]-x)**2 + (p[2]-z)**2 > 1;
  });
  return <group ref={group}>{children}</group>;
}

export default function SpaceScene({
  roomId,
  hall,
  hallGuide,
  worldKey,
  workshop,
  level,
  hasRoomSnapshot,
  reportScene,
  sceneConfig,
  charName,
  charPath,
  avatarHeightScale,
  socketClient,
  clients,
  chatBubbles,
  localClientId,
  onProfile,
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
  const [portal, setPortal] = useState<Portal | null>(null);
  const nearbyGameRef = useRef<string | null>(null);
  const [labelTune, setLabelTune] = useState<LabelTune>(DEFAULT_LABEL_TUNE);
  const virtualControls = useEngineInputStore();
  const orbit = useRef<OrbitControlsImpl | null>(null);
  const playingLevel = Boolean(level?.blocks.length);
  // The social scene uses oversized avatars. In a level the default 2.5-unit
  // body should match the height of the Rapier capsule.
  const hallView = hall?.snapshot();
  const furnished = roomObjects.some(o => o.modelDataUrl?.startsWith("ekza:asset:"));
  const lifeSize = playingLevel || !!hall || !!workshop || editingRoom || furnished;
  const avatarScale = lifeSize ? 1 : labelTune.avatarScale;
  // Leave the residents' faces readable between adjacent arrival slots.
  const nameScale = hallGuide ? 0.195 : lifeSize ? undefined : labelTune.nameScale;
  const nameOffset = (avatarHeightScale?: number) => hallGuide
    ? resolveAvatarWorldHeight({ avatarHeightScale }) - 1.25 + 0.96
    : lifeSize ? undefined : labelTune.nameOff;
  const [respawnRequest, setRespawnRequest] = useState(0);
  const placed = useRef(false);
  useLayoutEffect(() => {
    placed.current = false;
  }, [roomId]);
  useLayoutEffect(() => {
    // The authoritative snapshot may arrive after an offline first frame.
    // Do not teleport again on server edits or reconnects.
    if (!hasRoomSnapshot || !level || placed.current) return;
    placed.current = true;
    if (playingLevel) setRespawnRequest(value => value + 1);
  }, [hasRoomSnapshot, level, playingLevel]);
  const followTarget = useMemo(() => new Vector3(), []);
  const socialOffset = useRef<Vector3Tuple | null>(null);
  const mobileUi = useIsMobileUi();
  const beforeEditing = useRef<{ position: Vector3; target: Vector3 } | null>(null);
  const attachOrbit = useCallback((controls: OrbitControlsImpl | null) => {
    orbit.current = controls;
    if (!controls) return;
    const camera = controls.object;
    if (editingRoom) {
      // Frame the work area beside the player, above the drawer on phones.
      beforeEditing.current ??= { position: camera.position.clone(), target: controls.target.clone() };
      controls.target.set(mobileUi ? 0 : 1, mobileUi ? -3.7 : -0.75, mobileUi ? -3 : -4);
      camera.position.set(4.5, 3.2, 0.6);
      controls.update();
      return;
    }
    if (beforeEditing.current) {
      camera.position.copy(beforeEditing.current.position);
      controls.target.copy(beforeEditing.current.target);
      beforeEditing.current = null;
    }
    if (playingLevel && !socialOffset.current) {
      socialOffset.current = camera.position.clone().sub(controls.target).toArray();
      // Look down far enough to read the landing area beyond a ledge.
      camera.position.set(3.5, 7, 9.8).add(controls.target);
    } else if (!playingLevel && socialOffset.current) {
      controls.target.fromArray(SOCIAL_CAMERA_TARGET);
      camera.position.fromArray(socialOffset.current).add(controls.target);
      socialOffset.current = null;
    }
    controls.update();
  }, [playingLevel, editingRoom, mobileUi]);
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  useEffect(() => {
    if (!controlsEnabled) releaseMovementInput(virtualControls);
  }, [controlsEnabled, virtualControls]);
  const { active, standalone, instanceId, releaseId, close, run } = useExperience();
  const isolatedGame = run.status === "ready" && run.mode === "frame";
  useEffect(() => {
    if (!active) return;
    releaseMovementInput(virtualControls);
    return () => releaseMovementInput(virtualControls);
  }, [active, virtualControls]);
  useEffect(() => {
    const stillPlaced = roomObjects.some((object) =>
      object.kind === "experience" && object.id === instanceId && object.releaseId === releaseId);
    if (active && !standalone && !stillPlaced) close();
  }, [active, standalone, instanceId, releaseId, roomObjects, close]);
  useReleaseMovementInputOnHidden(virtualControls);
  const grassInstances = getGrassInstanceBudget(mobileUi);
  const quality = useSceneQuality({
    roomId,
    mobileUi,
    grassLimit: hall || roomEnvironmentId === "cosmic-grass" ? grassInstances : 0,
    paused: active || Boolean(workshop),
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

  useLayoutEffect(() => {
    enteredLinkIdsRef.current.clear();
    linkExitGraceFramesRef.current.clear();
    nearbyGameRef.current = null;
    setNearbyGameId(null);
    setPortal(null);
    setTransformingObject(false);
    releaseMovementInput(virtualControls);
  }, [roomId, setTransformingObject, virtualControls]);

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

  const interactions = useMemo(
    () => roomObjects.filter(object => object.kind === "experience" || object.kind === "link"),
    [roomObjects],
  );
  const activeLinks = useRef(new Set<string>());
  const handleLocalPlayerPosition = (position: Vector3Tuple) => {
    if (active || portal || editingRoom || !controlsEnabled) return;
    if (hall) {
      const gate = hall.move(position);
      if (gate) hall.enter(gate);
      return;
    }
    const controls = orbit.current;
    if (playingLevel && controls) {
      // Preserve the user's current orbit and zoom as the player moves.
      controls.object.position.sub(controls.target);
      controls.target.copy(followTarget);
      controls.object.position.add(controls.target);
    }
    const activeLinkIds = activeLinks.current;
    activeLinkIds.clear();
    let prompt: Portal | undefined;
    let nearestGame: string | null = null;
    let nearestDistance = GAME_LABEL_RADIUS;

    for (const object of interactions) {
      if (object.kind === "experience") {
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

      prompt ??= { url, newTab: object.openInNewTab ?? true };
      enteredLinkIdsRef.current.add(object.id);
    }

    if (prompt) setPortal(prompt);
    if (nearbyGameRef.current !== nearestGame) {
      nearbyGameRef.current = nearestGame;
      setNearbyGameId(nearestGame);
    }

    const previousIds = enteredLinkIdsRef.current;
    for (const id of previousIds) {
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
      {!workshop && !active && <LabelTunePanel tune={labelTune} setTune={setLabelTune} />}
      {!workshop && portal && <PortalPrompt portal={portal} dismiss={() => setPortal(null)} />}
      {playingLevel && controlsEnabled && !portal && !active && !editingRoom && (
        <button
          type="button"
          data-return-to-start=""
          aria-label={tr("Return to start")}
          onClick={() => {
            releaseMovementInput(virtualControls);
            setRespawnRequest(value => value + 1);
          }}
          className={[
            "fixed left-1/2 z-[8901] min-h-[44px] -translate-x-1/2 rounded-xl border border-white/20 bg-black/70 px-3 text-sm font-semibold text-white",
            mobileUi
              ? "portrait:bottom-[calc(env(safe-area-inset-bottom)+144px)] landscape:bottom-[calc(env(safe-area-inset-bottom)+16px)]"
              : "bottom-[calc(env(safe-area-inset-bottom)+1rem)]",
          ].join(" ")}
        >
          {tr("↺ Start")}
        </button>
      )}
      {quality.overlay}
      <PhysicsWorldViewport
        worldKey={hall ? "hall" : workshop ? worldKey : roomId}
        keyboardMap={SPACE_KEYBOARD_MAP}
        canvasProps={{
          dpr: [1, quality.dpr],
          camera: {
            position: SPACE_CAMERA_POSITION,
            near: 0.1,
            far: 1000,
            fov: 75,
          },
          style: { background: hall
            ? "#101932"
            : sceneConfig.background, visibility: isolatedGame ? "hidden" : "visible" },
          frameloop: hidden || isolatedGame ? "never" : "always",
        }}
        physicsProps={{ updatePriority: -3, gravity: [0, -15, 0], paused: hidden || isolatedGame }}
        canvasChildren={!workshop && !hall && (
          <>
            {roomEnvironmentId !== "studio-grid" && <CosmoDust count={quality.stars} />}
            <ambientLight castShadow intensity={0.5} />
            <directionalLight
              castShadow
              intensity={3}
              color="white"
              position={[0, 1, 0]}
            />
            <OrbitControls ref={attachOrbit} target={SOCIAL_CAMERA_TARGET} makeDefault enablePan={!playingLevel || editingRoom} enabled={!active && !portal && (controlsEnabled || editingRoom) && !isTransformingObject} />
          </>
        )}
      >
        {reportScene && <SceneFrame report={reportScene} />}
        {typeof workshop === "function" ? workshop(publishMovement) : workshop ?? <>
        {hall ? <HallScene
          grassInstances={grassInstances} visibleGrass={quality.grass} followTarget={followTarget}
          session={hall} enabled={controlsEnabled} mobile={mobileUi} guide={hallGuide}
        /> : <>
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
              bladeOptions={furnished ? SHORT_GRASS : undefined}
              groundColor={editingRoom ? "#283431" : furnished ? "#405637" : undefined}
              instances={grassInstances}
              visibleInstances={editingRoom ? 0 : quality.grass}
              patchWidth={SPACE_GRASS_CONFIG.patchWidth}
              terrainAmplitude={SPACE_GRASS_CONFIG.terrainAmplitude}
              terrainMinY={SPACE_GRASS_CONFIG.terrainMinY}
              position={SPACE_GRASS_CONFIG.position}
              windStrength={SPACE_GRASS_CONFIG.windStrength}
              windFrequency={SPACE_GRASS_CONFIG.windFrequency}
              gustAmplitude={SPACE_GRASS_CONFIG.gustAmplitude}
            />
          )}

          {editingRoom && roomEnvironmentId !== "studio-grid" && (
            <gridHelper position={[0, -1.68, 0]} args={[80, 80, "#84978e", "#42514c"]} />
          )}
          {roomEnvironmentId === "studio-grid" && (
            <>
              {playingLevel && (
                <>
                  <color attach="background" args={["#0b1021"]} />
                  <hemisphereLight args={["#e0f2fe", "#adbffc", 1.2]} />
                </>
              )}
              <gridHelper position={[0, playingLevel || editingRoom || furnished ? -1.68 : 0, 0]} args={[80, 80, "#38bdf8", "#1e293b"]} />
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

          {playingLevel && level && <LevelColliders blocks={level.blocks} />}

          <RoomObjects
            key={roomId}
            roomId={roomId}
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

        </>}
        {quality.monitor}
        <Player
          spawnPosition={hall?.spawn ?? level?.spawn}
          spawnYaw={hall ? hall.yaw - Math.PI : undefined}
          respawnRequest={hallView?.revision ?? respawnRequest}
          firstPerson={hallView?.first && !hallView.map}
          fallResetY={hall ? -4 : undefined}
          charName={charName}
          onProfile={onProfile && localClientId ? () => onProfile(localClientId) : undefined}
          charPath={charPath}
          avatarHeightScale={avatarHeightScale}
          chatMessage={labelTune.chatText || localChatMessage}
          controlsEnabled={controlsEnabled && !portal}
          followTarget={followTarget}
          onPosition={handleLocalPlayerPosition}
          onMovement={publishMovement}
          avatarScale={avatarScale}
          nameOffset={nameOffset(avatarHeightScale)}
          nameScale={nameScale}
          chatOffset={lifeSize ? undefined : labelTune.chatOff}
          chatScale={lifeSize ? undefined : labelTune.chatScale}
          onAvatarLoadingChange={onAvatarLoadingChange}
          strictAvatar={strictAvatar}
          onAvatarReady={onAvatarReady}
          onAvatarRenderError={onAvatarRenderError}
        />

        </>}
        {presenceActive && clients &&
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
              const name = (hall || workshop) && (!nickname || nickname === "Unknown") ? tr("Guest") : nickname;
              const visitor = avatar && name ? (
                <Character
                  key={client}
                  charPath={avatar}
                  onProfile={onProfile ? () => onProfile(client) : undefined}
                  avatarHeightScale={remoteAvatarHeightScale}
                  avatarScale={avatarScale}
                  motion={motion}
                  position={position}
                  playerName={name}
                  isLocalPlayer={false}
                  chatMessage={chatMessage}
                  nameOffset={nameOffset(remoteAvatarHeightScale)}
                  nameScale={workshop ? 0.26 : nameScale}
                  chatOffset={lifeSize ? undefined : labelTune.chatOff}
                  chatScale={lifeSize ? undefined : labelTune.chatScale}
                  groundOffset={1.25}
                />
              ) : (
                <UserWrapper
                  key={client}
                  position={position}
                  motion={motion}
                  name={name || "Undefined"}
                  onProfile={onProfile ? () => onProfile(client) : undefined}
                  chatMessage={chatMessage}
                />
              );
              return hall ? <HallVisitor key={client} hall={hall} peer={clients[client]}>{visitor}</HallVisitor> : visitor;
            })}
      </PhysicsWorldViewport>
    </>
  );
}
