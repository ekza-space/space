import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import { Group, MathUtils, LoopOnce, PerspectiveCamera, Vector3 } from "three";
import { WorldViewport } from "../../engine/runtime/WorldViewport";
import { animationStateForInput, normalizeAngle } from "../../engine/player/movement";
import { EMPTY_INPUT_FRAME } from "../../engine/types";
import { useHallAvatar } from "../portal-hall/useHallAvatar";
import { Observatory, SPAN } from "./Observatory";
import { Sky } from "./Sky";
import { isExhibit, githubStop } from "./content";

type View = {
  index: number;
  look: MutableRefObject<{ x: number; y: number }>;
  reduced: boolean;
  talking: boolean;
  onTalk: () => void;
  enter: () => void;
  ready: () => void;
  error: () => void;
};

function Kitten({
  reduced,
  talking,
  onTalk,
  ready,
  position,
}: Pick<View, "reduced" | "talking" | "onTalk" | "ready"> & { position: MutableRefObject<number> }) {
  const { model, action, mixer, idle, head, light } = useHallAvatar("/avatars/defaults/orbit-kitten.glb");
  const walk = action("walk"),
    run = action("run"),
    hello = action("Hop and Hello");
  const body = useRef<Group>(null!);
  const last = useRef(position.current);
  const clock = useRef(0);
  const signaled = useRef(false);
  useLayoutEffect(() => {
    walk.setEffectiveWeight(0).play();
    run.setEffectiveWeight(0).play();
    if (!reduced) {
      hello.reset().setLoop(LoopOnce, 1).setEffectiveWeight(1).play();
      hello.time = 1.04;
    }
    light(0.89);
  }, [reduced, hello, run, walk, light]);
  useFrame((_, d) => {
    const dt = Math.min(0.09, d);
    const t = (clock.current += dt);
    const dx = position.current - last.current;
    last.current = position.current;
    const speed = Math.abs(dx) / Math.max(dt, 0.00001);
    const state = animationStateForInput({
      ...EMPTY_INPUT_FRAME,
      right: dx > 0.001,
      left: dx < -0.001,
      sprint: speed > 2.2,
    });
    const moving = state !== "idle" && !reduced;
    if (moving && hello.isRunning()) hello.stop();
    const wave = hello.isRunning() ? 1 - MathUtils.smoothstep(hello.time, 3.54, 3.93) : 0;
    const yaw = moving ? (Math.sign(dx) * Math.PI) / 2 : -0.18;
    const actor = body.current;
    actor.position.x = position.current;
    actor.rotation.y += normalizeAngle(yaw - actor.rotation.y) * (reduced ? 1 : 1 - Math.exp(-dt * 12));
    const fast = MathUtils.damp(run.weight, moving && state === "run" ? 1 : 0, 14, dt);
    const slow = MathUtils.damp(walk.weight, moving && state === "walk" ? 1 : 0, 14, dt);
    walk.setEffectiveWeight(slow);
    run.setEffectiveWeight(fast);
    run.timeScale = MathUtils.clamp(speed / 4.5, 0.7, 1.9);
    walk.timeScale = MathUtils.clamp(speed / 1.55, 0.6, 1.35);
    hello.setEffectiveWeight(wave);
    idle.setEffectiveWeight(Math.max(0, 1 - slow - fast - wave));
    mixer.update(reduced ? 0 : dt);
    if (!moving && wave < 0.01 && head && !reduced)
      head.rotation.set(
        -0.07 + (talking ? 0.052 * Math.sin(7 * t) : 0),
        Math.sin(t * 0.88) * 0.07,
        Math.sin(t * 1.1) * 0.09,
        "YXZ"
      );
    if (!signaled.current) {
      signaled.current = true;
      ready();
    }
  });
  return (
    <group ref={body}>
      <primitive object={model} scale={2.72} dispose={null} />
      <Shadow position-y={0.035} opacity={0.7} scale={[2.02, 1.47, 1]} colorStop={0.16} />
      <mesh
        position-y={1.3}
        visible={false}
        onClick={(event) => {
          if (event.delta < 6) {
            event.stopPropagation();
            onTalk();
          }
        }}
      >
        <capsuleGeometry args={[0.68, 1.18, 5, 8]} />
      </mesh>
    </group>
  );
}

// Pull back to keep the emblem clear of the kitten when it waves.
function cameraOffset(index: number) {
  return index === githubStop ? 0.85 : isExhibit(index) ? 1 : 0;
}

function Stage(props: View) {
  const { index, look, reduced, enter, error } = props;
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
    const z = portrait
      ? 11.6 + 0.55 * mid + short * 1.65
      : 6.9 + mid * 0.9 + 1.1 * (1 - MathUtils.smoothstep(aspect, 1, 1.48));
    const width = 2 * z * Math.tan((cam.fov * Math.PI) / 360) * aspect;
    const framing = portrait ? -0.155 : 0.18 - 0.076 * mid;
    const center = x.current - width * framing;
    const y = portrait ? 2.37 - 0.13 * short : 1.48;
    cam.position.set(center + a.x * 1.7, (portrait ? 2.65 : 2.24) + a.y * 0.91, z + 0.09 * a.x);
    cam.lookAt(target.set(center + a.x * 0.27, y + a.y * 0.14, 0));
    light.current.position.x = x.current;
  }, -2);
  return (
    <>
      <Sky reduced={reduced} />
      <hemisphereLight args={["#d7e3ff", "#cfa6d6", 1.24]} />
      <directionalLight position={[3, 6, 4]} color="#fff4e3" intensity={2.02} />
      <directionalLight position={[-3, 1.5, 1.5]} color="#babfff" intensity={0.68} />
      <directionalLight position={[2, 4, -3]} color="#66ffff" intensity={3.1} />
      <group ref={light}>
        <pointLight position={[-2, 2, -1.7]} color="#cb8dff" intensity={11} distance={7} />
        <pointLight position={[1.8, 2.8, -2.5]} color="#4efae5" intensity={18} distance={7} />
      </group>
      <Observatory index={near} destination={index} reduced={reduced} enter={enter} />
      <Suspense fallback={null}>
        <Kitten {...props} position={x} />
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
        frameloop: !visible ? "never" : props.reduced ? "demand" : "always",
      }}
    >
      <Stage {...props} />
    </WorldViewport>
  );
}
