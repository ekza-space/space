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
import { Nativity } from "./Nativity";
import { Snowfall } from "./Snowfall";
import { firZ, stableZ } from "./season";

const grass = { width: 0.096, height: 0.245, joints: 3 };
const compactGrass = { width: 0.132, height: 0.242, joints: 2 };
type Props = { cycle: LightCycle; session: HallSession; mobile: boolean; grassInstances: number; visibleGrass: number; touring?: boolean };
export function MeadowScene({ cycle, session, mobile, grassInstances, visibleGrass, touring = false }: Props) {
  const { map, season, style, snow } = useSyncExternalStore(session.subscribe, session.snapshot);
  const winter = season !== "meadow";
  const meadow = useMemo(() => growMeadow(mobile, winter), [mobile, winter]);
  const gl = useThree(s => s.gl);
  const fir = useRef<Group>(null);
  const stable = useRef<Group>(null);
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, season, meadow]);
  useEffect(() => {
    if (style !== "auto") return;
    const check = () => session.refreshSeason(new Date());
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [session, style]);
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
    if (winter && !touring) {
      // Cut away decorations between the chase camera and the avatar.
      const [x, , z] = session.position;
      const dx = camera.position.x - x, dz = camera.position.z - z;
      if (fir.current) {
        const offset = z - firZ(season);
        const t = Math.max(0, Math.min(1, -(x * dx + offset * dz) / (dx * dx + dz * dz || 1)));
        fir.current.visible = map || Math.hypot(x + t * dx, offset + t * dz) > 2.54;
      }
      if (stable.current) {
        // Test the camera segment against the rectangular footprint, including the corners.
        const mx = x + dx / 2, mz = z - stableZ + dz / 2;
        stable.current.visible = map || Math.abs(mx) > 2.55 + Math.abs(dx) / 2 ||
          Math.abs(mz) > 1.39 + Math.abs(dz) / 2 ||
          Math.abs(mx * dz - mz * dx) > 2.55 * Math.abs(dz) + 1.39 * Math.abs(dx);
      }
    }
    if (!meadow.air) return;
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
      {!map && <HallSky cycle={cycle} winter={winter} />}
      <primitive object={meadow.root} dispose={null} />
      {winter && <group ref={fir} position={[0, .81, firZ(season)]}>
        <FestiveFir cycle={cycle} mobile={mobile} />
      </group>}
      {season === "christmas" && <group ref={stable} position={[0, .81, stableZ]}>
        <Nativity cycle={cycle} mobile={mobile} />
      </group>}
      {winter && snow && !map && <Snowfall mobile={mobile} />}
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
