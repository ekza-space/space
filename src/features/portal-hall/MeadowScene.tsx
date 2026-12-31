import { Suspense, useEffect, useMemo, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { InstancedMesh } from "three";
import { GrassBlades } from "../../components/3d/GrassField";
import { SPACE_GRASS_CONFIG } from "../scenes/sceneConfig";
import { dispose } from "../academy/kit";
import type { HallSession } from "./navigation";
import { HallSky } from "./HallSky";
import type { LightCycle } from "./lightCycle";
import { growMeadow } from "./meadow";

const grass = { width: 0.096, height: 0.245, joints: 3 };
const compactGrass = { width: 0.132, height: 0.242, joints: 2 };
type Props = { cycle: LightCycle; session: HallSession; mobile: boolean; grassInstances: number; visibleGrass: number };
export function MeadowScene({ cycle, session, mobile, grassInstances, visibleGrass }: Props) {
  const { map } = useSyncExternalStore(session.subscribe, session.snapshot);
  const meadow = useMemo(() => growMeadow(mobile), [mobile]);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  useEffect(
    () => () => {
      meadow.root.traverse((node) => {
        if (node instanceof InstancedMesh) node.dispose();
      });
      dispose(meadow.root);
    },
    [meadow],
  );
  useFrame((_, dt) => {
    meadow.air.visible = !map;
    if (!map && !reduced.matches) {
      meadow.time.value += Math.min(0.1, dt);
      meadow.fly();
    }
  });
  const { windStrength, windFrequency, gustAmplitude } = SPACE_GRASS_CONFIG;
  return (
    <>
      <fog attach="fog" args={["#ffedd4", map ? 300 : 29, map ? 400 : 126]} />
      {!map && <HallSky cycle={cycle} />}
      <primitive object={meadow.root} dispose={null} />
      <Suspense fallback={null}>
        <GrassBlades
          instances={grassInstances}
          visibleInstances={map ? 0 : visibleGrass}
          bladeOptions={mobile ? compactGrass : grass}
          planting={meadow.planting}
          windClock={meadow.time}
          windStrength={windStrength}
          windFrequency={windFrequency}
          gustAmplitude={gustAmplitude}
          daylight={cycle.daylight}
          sunlight={1}
        />
      </Suspense>
    </>
  );
}
