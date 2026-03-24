// @ts-nocheck
import { Canvas } from "@react-three/fiber";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Suspense } from "react";

import { useVirtualControlsStore } from "../input/VirtualControlsContext";
import { useReleaseMovementInputOnHidden } from "../../utils/useReleaseMovementInputOnHidden";
import CosmoDust from "../3d/CosmoDust";
import GrassField from "../3d/GrassField";
import { Ground } from "../ground";
import { Player } from "../player";
import { Character, UserWrapper } from "../character";

// 0 = flat, >0 = bumpy
const GRASS_TERRAIN_AMPLITUDE = 0;
const GRASS_TERRAIN_MIN_Y = 0;
const GRASS_WIND_STRENGTH = 0.07;
const GRASS_WIND_FREQUENCY = 0.03;
const GRASS_GUST_AMPLITUDE = 0.07;
const GRASS_PATCH_WIDTH = 80;
const GRASS_FIELD_POSITION: [number, number, number] = [0, -1.7, 0];
const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = GRASS_PATCH_WIDTH / 2;

type SceneConfig = {
  background: string;
};

type SpaceSceneProps = {
  sceneConfig: SceneConfig;
  charName: string;
  charPath: string;
  socketClient: any;
  clients: Record<string, any>;
  chatBubbles: Record<string, { message: string; expiresAt: number }>;
  localClientId?: string;
  controlsEnabled?: boolean;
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
}: SpaceSceneProps) {
  const virtualControls = useVirtualControlsStore();
  useReleaseMovementInputOnHidden(virtualControls);

  const localChatMessage = localClientId
    ? chatBubbles[localClientId]?.message
    : undefined;
  return (
    <KeyboardControls
      map={[
        { name: "forward", keys: ["ArrowUp", "w", "W"] },
        { name: "backward", keys: ["ArrowDown", "s", "S"] },
        { name: "left", keys: ["ArrowLeft", "a", "A"] },
        { name: "right", keys: ["ArrowRight", "d", "D"] },
        { name: "jump", keys: ["Space"] },
      ]}
    >
      <Canvas
        camera={{ position: [5, 3, 14], near: 0.1, far: 1000, fov: 75 }}
        style={{ backgroundColor: sceneConfig.background }}
        frameloop="always"
      >
        <CosmoDust />
        <ambientLight castShadow intensity={0.5} />
        <directionalLight
          castShadow
          intensity={3}
          color="white"
          position={[0, 1, 0]}
        />
        <OrbitControls />
        <Suspense fallback={null}>
          <Physics gravity={[0, -15, 0]}>
            {/* fallback floor matches grass patch size */}
            <RigidBody
              type="fixed"
              colliders={false}
              position={[
                GRASS_FIELD_POSITION[0],
                GRASS_FIELD_POSITION[1] - FALLBACK_GROUND_HALF_HEIGHT - 0.05,
                GRASS_FIELD_POSITION[2],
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
            <GrassField
              patchWidth={GRASS_PATCH_WIDTH}
              terrainAmplitude={GRASS_TERRAIN_AMPLITUDE}
              terrainMinY={GRASS_TERRAIN_MIN_Y}
              position={GRASS_FIELD_POSITION}
              windStrength={GRASS_WIND_STRENGTH}
              windFrequency={GRASS_WIND_FREQUENCY}
              gustAmplitude={GRASS_GUST_AMPLITUDE}
            />
            {/* <Ground /> */}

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
                    <Character
                      key={client}
                      charPath={avatar}
                      rotationY={rotation}
                      position={position}
                      playerName={nickname}
                      isLocalPlayer={false}
                      chatMessage={chatMessage}
                    />
                  ) : (
                    <UserWrapper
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
