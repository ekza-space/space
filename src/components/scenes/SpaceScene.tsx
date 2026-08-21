import { Canvas } from "@react-three/fiber";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

import { useVirtualControlsStore } from "../input/VirtualControlsContext";
import { useReleaseMovementInputOnHidden } from "../../utils/useReleaseMovementInputOnHidden";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import {
  getGrassInstanceBudget,
  SPACE_GRASS_CONFIG,
  SPACE_KEYBOARD_MAP,
} from "../../features/scenes/sceneConfig";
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
import GrassField from "../3d/GrassField";
import { Player } from "../player";
import { Character, UserWrapper } from "../character";
import LabelTunePanel, {
  DEFAULT_LABEL_TUNE,
  type LabelTune,
} from "../dev/LabelTunePanel";

const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = SPACE_GRASS_CONFIG.patchWidth / 2;
const SPACE_CAMERA_POSITION: [number, number, number] = [5, 3, 14];
const LINK_EXIT_STABILITY_FRAMES = 2;
const RemoteCharacter = Character as any;
const RemoteUserWrapper = UserWrapper as any;

type SpaceSceneProps = {
  sceneConfig: SceneConfig;
  charName: string;
  charPath: string;
  socketClient: RealtimeSocket | null;
  clients: RemoteClients;
  chatBubbles: Record<string, ChatBubbleState>;
  localClientId?: string;
  controlsEnabled?: boolean;
  roomEnvironmentId: RoomEnvironmentId;
  roomObjects: RoomAssetInstance[];
  selectedRoomObjectId: string | null;
  roomTransformMode: RoomTransformMode;
  onSelectRoomObject: (id: string | null) => void;
  onUpdateRoomObject: (id: string, patch: Partial<RoomAssetInstance>) => void;
  onTransformObjectCommit?: () => void;
  onTransformObjectCommitStart?: () => void;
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
  sceneConfig,
  charName,
  charPath,
  socketClient,
  clients,
  chatBubbles,
  localClientId,
  controlsEnabled = true,
  roomEnvironmentId,
  roomObjects,
  selectedRoomObjectId,
  roomTransformMode,
  onSelectRoomObject,
  onUpdateRoomObject,
  onTransformObjectCommitStart,
  onTransformObjectCommit,
}: SpaceSceneProps) {
  const [isTransformingObject, setIsTransformingObject] = useState(false);
  const [labelTune, setLabelTune] = useState<LabelTune>(DEFAULT_LABEL_TUNE);
  const virtualControls = useVirtualControlsStore();
  const mobileUi = useIsMobileUi();
  useReleaseMovementInputOnHidden(virtualControls);
  const grassInstances = getGrassInstanceBudget(mobileUi);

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
  }, [handleDeselectObject]);

  const handleLocalPlayerPosition = (position: Vector3Tuple) => {
    const activeLinkIds = new Set<string>();

    for (const object of roomObjects) {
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
    <LabelTunePanel tune={labelTune} setTune={setLabelTune} />
    <KeyboardControls
      map={SPACE_KEYBOARD_MAP}
    >
      <Canvas
        camera={{
          position: SPACE_CAMERA_POSITION,
          near: 0.1,
          far: 1000,
          fov: 75,
        }}
        style={{ backgroundColor: sceneConfig.background }}
        frameloop="always"
      >
        {roomEnvironmentId !== "studio-grid" && <CosmoDust />}
        <ambientLight castShadow intensity={0.5} />
        <directionalLight
          castShadow
          intensity={3}
          color="white"
          position={[0, 1, 0]}
        />
        <OrbitControls makeDefault enabled={!isTransformingObject} />
        <Suspense fallback={null}>
          <Physics gravity={[0, -15, 0]}>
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

            <Player
              charName={charName}
              charPath={charPath}
              socket={socketClient}
              chatMessage={labelTune.chatText || localChatMessage}
              controlsEnabled={controlsEnabled}
              onPosition={handleLocalPlayerPosition}
              avatarScale={labelTune.avatarScale}
              nameOffset={labelTune.nameOff}
              nameScale={labelTune.nameScale}
              chatOffset={labelTune.chatOff}
              chatScale={labelTune.chatScale}
            />

            {clients &&
              Object.keys(clients)
                .filter((clientKey) => clientKey !== socketClient?.id)
                .map((client) => {
                  const { position, avatar, nickname, rotation } = clients[client];
                  if (!position) return null;
                  const chatMessage = chatBubbles[client]?.message;
                  return avatar && nickname ? (
                    <RemoteCharacter
                      key={client}
                      charPath={avatar}
                      rotationY={rotation}
                      position={position}
                      playerName={nickname}
                      isLocalPlayer={false}
                      chatMessage={chatMessage}
                      groundOffset={1.25}
                    />
                  ) : (
                    <RemoteUserWrapper
                      key={client}
                      position={position}
                      name={nickname || "Undefined"}
                      chatMessage={chatMessage}
                    />
                  );
                })}
          </Physics>
        </Suspense>
      </Canvas>
    </KeyboardControls>
    </>
  );
}
