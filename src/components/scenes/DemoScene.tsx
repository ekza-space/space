import { Canvas } from "@react-three/fiber";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import { KeyboardControls, OrbitControls, Sky } from "@react-three/drei";
import { Suspense } from "react";

import { VirtualControlsProvider } from "../input/VirtualControlsContext";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import {
  getGrassInstanceBudget,
  SPACE_GRASS_CONFIG,
  SPACE_KEYBOARD_MAP,
} from "../../features/scenes/sceneConfig";
import GrassField from "../3d/GrassField";
import { Player } from "../player";

const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = SPACE_GRASS_CONFIG.patchWidth / 2;
const DEMO_CAMERA_POSITION: [number, number, number] = [5, 3, 12];

// Dev sample avatar (see utils/basics.js) — "toka". Override with ?avatar=<ipfs|url>.
const DEMO_AVATAR = "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN";

function resolveDemoAvatar(): string {
  if (typeof window === "undefined") return DEMO_AVATAR;
  const q = new URLSearchParams(window.location.search).get("avatar");
  return q && q.trim() ? q.trim() : DEMO_AVATAR;
}

/**
 * Minimal embeddable demo: a character standing on the grass field under a sky.
 * No header, chat, room builder, wallet, or realtime — just the world, so the
 * /demo route loads fast and clean inside an iframe.
 */
export default function DemoScene() {
  const mobileUi = useIsMobileUi();
  const grassInstances = getGrassInstanceBudget(mobileUi);
  const charPath = resolveDemoAvatar();

  return (
    <VirtualControlsProvider>
      <div style={{ position: "fixed", inset: 0, background: "#bfe1f3" }}>
        <KeyboardControls map={SPACE_KEYBOARD_MAP}>
          <Canvas
            shadows
            camera={{
              position: DEMO_CAMERA_POSITION,
              near: 0.1,
              far: 1000,
              fov: 70,
            }}
            frameloop="always"
          >
            <Sky
              sunPosition={[12, 8, 6]}
              turbidity={6}
              rayleigh={1.2}
              mieCoefficient={0.005}
              mieDirectionalG={0.8}
            />
            <fog attach="fog" args={["#cfe6f5", 40, 140]} />
            <hemisphereLight args={["#eaf6ff", "#3a5d3a", 1.1]} />
            <ambientLight intensity={0.4} />
            <directionalLight
              castShadow
              intensity={2.6}
              color="#fff6e0"
              position={[12, 14, 6]}
            />

            <OrbitControls
              makeDefault
              enablePan={false}
              minDistance={6}
              maxDistance={22}
              maxPolarAngle={Math.PI / 2.05}
            />

            <Suspense fallback={null}>
              <Physics gravity={[0, -15, 0]}>
                {/* invisible floor matching the grass patch */}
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

                <Player
                  charName="Ekza"
                  charPath={charPath}
                  socket={null}
                  controlsEnabled
                />
              </Physics>
            </Suspense>
          </Canvas>
        </KeyboardControls>
      </div>
    </VirtualControlsProvider>
  );
}
