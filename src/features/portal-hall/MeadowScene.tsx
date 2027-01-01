import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Group, InstancedMesh } from "three";
import { GrassBlades } from "../../components/3d/GrassField";
import { SPACE_GRASS_CONFIG } from "../scenes/sceneConfig";
import { dispose } from "../academy/kit";
import type { HallSession } from "./navigation";
import { HallSky } from "./HallSky";
import type { LightCycle } from "./lightCycle";
import { growMeadow } from "./meadow";
import { FestiveFir } from "./FestiveFir";
import { Tableau } from "../nativity/Tableau";
import { Snowfall } from "./Snowfall";
import { scenery, stableZ, stageCenter, stageDepth, stageX } from "./season";

const grass = { width: 0.096, height: 0.245, joints: 3 };
const compactGrass = { width: 0.132, height: 0.242, joints: 2 };
type Props = { cycle: LightCycle; session: HallSession; mobile: boolean; grassInstances: number; visibleGrass: number; interactive: boolean | "tour" };
export function MeadowScene({ cycle, session, mobile, grassInstances, visibleGrass, interactive }: Props) {
  const { map, season, born, snow, story } = useSyncExternalStore(session.subscribe, session.snapshot);
  const { ground, display } = scenery[season];
  const festive = display !== "none";
  const flakes = festive && snow && !map;
  const meadow = useMemo(() => growMeadow(mobile, ground), [mobile, ground]);
  const gl = useThree(s => s.gl);
  const fir = useRef<Group>(null);
  const stable = useRef<Group>(null);
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, season, meadow]);
  useEffect(() => {
    // Align with midnight in UTC and UTC+3, including tabs woken from sleep.
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      session.refreshSeason(new Date());
      timer = window.setTimeout(check, 60_000 - Date.now() % 60_000);
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [session]);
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
  useFrame(({ camera }, dt) => {
    if (festive && interactive !== "tour") {
      // Cut away decorations between the chase camera and the avatar.
      const [x, , z] = session.position;
      const dx = camera.position.x - x, dz = camera.position.z - z;
      if (fir.current) {
        const t = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz || 1)));
        fir.current.visible = map || Math.hypot(x + t * dx, z + t * dz) > 2.54;
      }
      if (stable.current) {
        // Test the camera segment against the rectangular footprint, including the corners.
        const mx = x + dx / 2, mz = z - stageCenter + dz / 2;
        stable.current.visible = map || Math.abs(mx) > stageX + Math.abs(dx) / 2 ||
          Math.abs(mz) > stageDepth + Math.abs(dz) / 2 ||
          Math.abs(mx * dz - mz * dx) > stageX * Math.abs(dz) + stageDepth * Math.abs(dx);
      }
    }
    if (!meadow.air) return;
    meadow.air.visible = !map;
    meadow.dust.visible = !flakes;
    if (!map && !reduced.matches) {
      meadow.time.value += Math.min(0.1, dt);
      meadow.fly();
    }
  });
  const { windStrength, windFrequency, gustAmplitude } = SPACE_GRASS_CONFIG;
  return (
    <>
      <fog attach="fog" args={["#ffedd4", map ? 300 : 29, map ? 400 : 126]} />
      {!map && <HallSky cycle={cycle} winter={festive} />}
      <primitive object={meadow.root} dispose={null} />
      {display === "fir" && <group ref={fir} position={[0, .81, 0]}>
        <FestiveFir cycle={cycle} mobile={mobile} />
      </group>}
      {display === "stable" && !story && <group ref={stable} position={[0, .81, stableZ]}>
        <Tableau cycle={cycle} mobile={mobile} born={born}
          onSelect={interactive !== true || map ? undefined : who => session.openStory(who)} />
      </group>}
      {flakes && <Snowfall mobile={mobile} light={ground === "drifts"} />}
      {meadow.planting && <Suspense fallback={null}>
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
      </Suspense>}
    </>
  );
}
