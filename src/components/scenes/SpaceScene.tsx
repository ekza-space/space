import { Canvas } from "@react-three/fiber";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Suspense, useEffect, useState } from "react";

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
} from "../../world/types";
import CosmoDust from "../3d/CosmoDust";
import GrassField from "../3d/GrassField";
import { Player } from "../player";
import { Character, UserWrapper } from "../character";

const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = SPACE_GRASS_CONFIG.patchWidth / 2;
const SPACE_CAMERA_POSITION: [number, number, number] = [5, 3, 14];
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
  const virtualControls = useVirtualControlsStore();
  const mobileUi = useIsMobileUi();
  useReleaseMovementInputOnHidden(virtualControls);
  const grassInstances = getGrassInstanceBudget(mobileUi);

  useEffect(() => {
    if (!selectedRoomObjectId) {
      setIsTransformingObject(false);
    }
  }, [selectedRoomObjectId]);

  const localChatMessage = localClientId
    ? chatBubbles[localClientId]?.message
    : undefined;

  return (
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
              onSelectObject={onSelectRoomObject}
              onUpdateObject={onUpdateRoomObject}
              onTransformInteractionStart={() => setIsTransformingObject(true)}
              onTransformInteractionEnd={() => setIsTransformingObject(false)}
              isTransforming={isTransformingObject}
              onTransformStart={onTransformObjectCommitStart}
              onTransformEnd={() => setIsTransformingObject(false)}
              onTransformCommit={onTransformObjectCommit}
            />

            <Player
              charName={charName}
              charPath={charPath}
              socket={socketClient}
              chatMessage={localChatMessage}
              controlsEnabled={controlsEnabled}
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
  );
}
