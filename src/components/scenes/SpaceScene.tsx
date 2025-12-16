// @ts-nocheck
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Suspense } from "react";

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

type SceneConfig = {
  background: string;
};

type SpaceSceneProps = {
  sceneConfig: SceneConfig;
  charName: string;
  charPath: string;
  socketClient: any;
  clients: Record<string, any>;
};

export default function SpaceScene({
  sceneConfig,
  charName,
  charPath,
  socketClient,
  clients,
}: SpaceSceneProps) {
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
            <GrassField
              terrainAmplitude={GRASS_TERRAIN_AMPLITUDE}
              terrainMinY={GRASS_TERRAIN_MIN_Y}
              windStrength={GRASS_WIND_STRENGTH}
              windFrequency={GRASS_WIND_FREQUENCY}
              gustAmplitude={GRASS_GUST_AMPLITUDE}
            />
            {/* <Ground /> */}

            <Player charName={charName} charPath={charPath} socket={socketClient} />

            {clients &&
              Object.keys(clients)
                .filter((clientKey) => clientKey !== socketClient?.id)
                .map((client) => {
                  const { position, avatar, nickname, rotation } = clients[client];
                  if (!position) return null;
                  return avatar && nickname ? (
                    <Character
                      key={client}
                      charPath={avatar}
                      rotationY={rotation}
                      position={position}
                      playerName={nickname}
                      isLocalPlayer={false}
                    />
                  ) : (
                    <UserWrapper
                      key={client}
                      position={[position[0], position[1] + 2, position[2]]}
                      name={nickname || "Undefined"}
                    />
                  );
                })}
          </Physics>
        </Suspense>
      </Canvas>
    </KeyboardControls>
  );
}
