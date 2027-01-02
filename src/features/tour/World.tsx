import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { TourGuide } from "./TourGuide";
import { Group, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { WorldViewport } from "../../engine/runtime/WorldViewport";
import { Observatory, SPAN } from "./Observatory";
import { Sky } from "./Sky";
import { ids, isExhibit, githubStop } from "./content";

import { Arrival, Flight, handoff } from "./Arrival";
import { WalkCamera, type WalkControl } from "./Walk";

export type View = {
  progress: number;
  walk: WalkControl | null;
  paused: boolean;
  reading: boolean;
  onReach: (index: number) => void;
  onRead: () => void;
  index: number;
  look: MutableRefObject<{ x: number; y: number }>;
  reduced: boolean;
  talking: boolean;
  onTalk: () => void;
  onKitten: (visible: boolean) => void;
  enter: () => void;
  ready: () => void;
  error: () => void;
};

// Pull back to keep the emblem clear of the kitten when it waves.
function cameraOffset(index: number) {
  return index === githubStop ? 0.85 : isExhibit(index) ? 1 : 0;
}

function Stage(props: View) {
  const { index, look, reduced, enter, error, progress, walk, paused, onReach } = props;
  const cam = useThree((state) => state.camera) as PerspectiveCamera;
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, index]);
  const x = useRef(index * SPAN);
  const [near, stage] = useState(index);
  const partial = useRef(cameraOffset(index));
  const target = useMemo(() => new Vector3(), []);
  const orbit = useRef({ x: 0, y: 0 });
  const light = useRef<Group>(null!);
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", error);
    return () => canvas.removeEventListener("webglcontextlost", error);
  }, [gl, error]);
  useFrame(({ size }, d) => {
    const dt = Math.min(0.09, d);
    const aspect = size.width / size.height;
    const portrait = aspect <= 1;
    const desired = index * SPAN;
    if (walk) {
      x.current = desired;
      if (near !== index) stage(index);
      light.current.position.x = desired;
      return;
    }
    const dx = desired - x.current;
    if (reduced || Math.abs(dx) < 0.001) x.current = desired;
    else
      x.current +=
        Math.sign(dx) *
        Math.min(Math.abs(dx) * (1 - Math.exp(-6 * dt)), dt * Math.max(8.5, Math.abs(dx) * 1.6));
    const scene = Math.round(x.current / SPAN);
    if (near !== scene) stage(scene);
    const mid = (partial.current = MathUtils.damp(
      partial.current,
      cameraOffset(scene),
      reduced ? 10000 : 6,
      dt
    ));
    const a = orbit.current;
    a.x = MathUtils.damp(a.x, reduced ? 0 : look.current.x, 6, dt);
    a.y = MathUtils.damp(a.y, reduced ? 0 : look.current.y, 6, dt);
    // Keep the kitten below the copy and above the actions on narrow screens.
    const short = portrait ? 1 - MathUtils.smoothstep(size.height, 550, 775) : 0;
    if (progress < handoff) return;
    const descent = 1 - MathUtils.smoothstep(progress, handoff, 1);
    if (cam.view?.enabled || cam.fov !== 39) {
      cam.clearViewOffset();
      cam.fov = 39;
      cam.updateProjectionMatrix();
    }
    const z = portrait
      ? 11.6 + 0.55 * mid + short * 1.65
      : 6.9 + mid * 0.9 + 1.1 * (1 - MathUtils.smoothstep(aspect, 1, 1.48));
    const width = 2 * z * Math.tan((cam.fov * Math.PI) / 360) * aspect;
    const framing = portrait ? -0.155 : 0.18 - 0.076 * mid;
    const center = x.current - width * framing;
    const y = portrait ? 2.37 - 0.13 * short : 1.48;
    cam.position.set(
      center + a.x * 1.7,
      (portrait ? 2.65 : 2.24) + a.y * 0.91 + descent * 3,
      z + 0.09 * a.x + descent * 6
    );
    cam.lookAt(target.set(center + a.x * 0.27, y + a.y * 0.14 + descent * 5.5, 0));
    light.current.position.x = x.current;
  }, -2);
  return (
    <>
      {walk && (
        <WalkCamera control={walk} start={index} onReach={onReach} paused={paused} reduced={reduced} />
      )}
      <Sky reduced={reduced} />
      <hemisphereLight args={["#d7e3ff", "#cfa6d6", 1.24]} />
      <directionalLight position={[3, 6, 4]} color="#fff4e3" intensity={2.02} />
      <directionalLight position={[-3, 1.5, 1.5]} color="#babfff" intensity={0.68} />
      <directionalLight position={[2, 4, -3]} color="#66ffff" intensity={3.1} />
      <group ref={light}>
        <pointLight position={[-2, 2, -1.7]} color="#cb8dff" intensity={11} distance={7} />
        <pointLight position={[1.8, 2.8, -2.5]} color="#4efae5" intensity={18} distance={7} />
      </group>
      <Observatory
        index={near}
        destination={index}
        reduced={reduced}
        enter={enter}
        walking={!!walk}
        onRead={props.onRead}
      />
      <Suspense fallback={null}>
        <TourGuide {...props} position={x} />
      </Suspense>
    </>
  );
}

const keys = [
  { name: "next", keys: ["ArrowRight", "KeyD"] },
  { name: "prev", keys: ["ArrowLeft", "KeyA"] },
];
export function World(props: View) {
  const [visible, show] = useState(!document.hidden);
  useEffect(() => {
    const page = () => show(!document.hidden);
    document.addEventListener("visibilitychange", page);
    return () => document.removeEventListener("visibilitychange", page);
  }, []);
  return (
    <WorldViewport
      keyboardMap={keys}
      canvasProps={{
        camera: { position: [0, 2.24, 6.9], near: 0.08, far: 90, fov: 39 },
        gl: { alpha: false, antialias: true, powerPreference: "high-performance" },
        dpr: [1, 1.55],
        flat: true,
        frameloop: !visible
          ? "never"
          : props.reading || props.reduced || props.progress === 0
            ? "demand"
            : "always",
      }}
    >
      <Suspense fallback={null}>
        {props.progress < handoff && <Arrival progress={props.progress} />}
        <group visible={props.progress >= handoff}>
          <Stage {...props} />
        </group>
        {props.progress > 0 && props.progress < 1 && <Flight progress={props.progress} />}
      </Suspense>
    </WorldViewport>
  );
}
