import { Component, Suspense, useLayoutEffect, useMemo, useRef, useEffect, useState } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { Html, type CalculatePosition } from "@react-three/drei/web/Html.js";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import {
  AnimationMixer,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { tr } from "../../i18n";
import { KITTEN_AVATAR } from "../avatar/defaultAvatars";
import type { LightCycle } from "./lightCycle";
import type { HallSession } from "./navigation";
import "./HallKitten.css";

type Props = {
  session: HallSession;
  cycle: LightCycle;
  enabled: boolean;
  onTalk: () => void;
  speech?: string;
  mobile: boolean;
};

// Both stops are on the flat part of the plaza, just beside the bridge.
// Stay clear of arrival slots and leave the centre aisle open.
const wideStops = [
  [4.25, 12.75],
  [3.05, 10.5],
] as const;
const portraitStops = [
  [3.1, 13.1],
  [2.4, 10.55],
] as const;

function Guide({ session, cycle, enabled, onTalk, speech: reply, mobile }: Props) {
  const stops = mobile && window.innerWidth < window.innerHeight ? portraitStops : wideStops;
  const [welcoming, greet] = useState(true);
  useEffect(() => {
    if (reply) greet(false);
    const timer = window.setTimeout(() => greet(false), 8500);
    return () => window.clearTimeout(timer);
  }, [reply]);
  const speech =
    reply || (welcoming ? tr("Мяу, добро пожаловать! Нажми на меня, покажу комнаты.") : undefined);
  const asset = useLoader(GLTFLoader, KITTEN_AVATAR.url);
  const root = useRef<Group>(null!);
  const tag = useRef<HTMLDivElement>(null);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const motion = useRef({ target: 1, wait: 6, greeted: false, elapsed: 0 });
  const { model, mixer, idle, walk, hello, head, fill } = useMemo(() => {
    const model = clone(asset.scene);
    // A soft fill keeps the face readable at night. No new scene light,
    // extra shadow pass or changes to another player's shared kitten.
    const fill = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    model.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
      const base = o.material;
      if (!fill.has(base)) {
        const material = base.clone();
        material.emissiveMap = base.map;
        fill.set(base, material);
      }
      o.material = fill.get(base);
    });
    const mixer = new AnimationMixer(model);
    const action = (name: string) => mixer.clipAction(asset.animations.find((c) => c.name.startsWith(name))!);
    return {
      model,
      mixer,
      fill,
      idle: action("idle"),
      walk: action("walk"),
      hello: action("Hop and Hello"),
      head: model.getObjectByName("head")!,
    };
  }, [asset]);

  useLayoutEffect(() => {
    idle.play();
    walk.setEffectiveWeight(0).play();
    const skeletons = new Set<Skeleton>();
    model.traverse((o) => {
      if (o instanceof SkinnedMesh) skeletons.add(o.skeleton);
    });
    return () => {
      mixer.stopAllAction();
      // Suspense can replay layout effects when another guest loads.
      // Keep bindings with their private mixer for as long as actions live.
      fill.forEach((material) => material.dispose());
      skeletons.forEach((skeleton) => skeleton.dispose());
    };
  }, [model, mixer, idle, walk, fill]);

  // Keep the speech bubble inside the screen at portrait aspect ratios.
  // Stop clamping once the kitten itself moves out of view.
  const project = useMemo<CalculatePosition>(() => {
    const point = new Vector3();
    return (object, camera, { width, height }) => {
      point.setFromMatrixPosition(object.matrixWorld).project(camera);
      const inset = Math.min(width / 2, speech ? 123 : 86);
      const x = MathUtils.clamp(((1 + point.x) * width) / 2, inset, width - inset);
      return [Math.abs(point.x) <= 1 ? x : -300, ((1 - point.y) * height) / 2];
    };
  }, [speech]);

  useFrame(({ camera }, delta) => {
    const group = root.current;
    if (!group) return;
    const { position: p } = group;
    const [x, y, z] = session.position;
    const distance = Math.hypot(x - p.x, z - p.z);
    const m = motion.current;
    if (distance > 10) m.greeted = false;
    group.visible =
      !session.snapshot().map &&
      distance < 35 &&
      (distance > 1 || y > 3.2) &&
      camera.position.distanceToSquared(p) > 1;
    if (tag.current) {
      tag.current.hidden = !group.visible || !enabled || distance > 13;
      tag.current.style.opacity = String(1 - MathUtils.smoothstep(distance, 9, 13));
    }
    if (!group.visible) return;
    const bounce = 0.24 * (1 - cycle.daylight.value);
    fill.forEach((material, base) =>
      material.emissive.copy(base.color).multiplyScalar(bounce).add(base.emissive)
    );
    const dt = Math.min(delta, 0.08);
    m.elapsed += dt;
    if (!m.greeted && distance < 9.5) {
      m.greeted = true;
      m.wait = 5;
      if (!reduced.matches) {
        hello.reset().setEffectiveWeight(1).play();
        hello.time = 0.96;
      }
    }

    const [tx, tz] = stops[m.target];
    const remaining = Math.hypot(tx - p.x, tz - p.z);
    const pause = reduced.matches || speech || !enabled || distance < 3;
    if (!pause) m.wait -= dt;
    const leaving = !pause && m.wait <= 0;
    const yaw = leaving
      ? Math.atan2(tx - p.x, tz - p.z)
      : distance < 10
        ? Math.atan2(x - p.x, z - p.z)
        : -0.35;
    const turn = MathUtils.euclideanModulo(yaw - group.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
    group.rotation.y += turn * (1 - Math.exp(-8 * dt));
    const walking = leaving && Math.abs(turn) < 0.45;
    if (walking) {
      // The planted paw covers ~0.20 model units in 0.32 s at native speed.
      const stride = remaining > 0 ? Math.min(1, (dt * 1.55) / remaining) : 1;
      p.x += (tx - p.x) * stride;
      p.z += (tz - p.z) * stride;
      if (stride === 1) {
        m.target = 1 - m.target;
        m.wait = m.target ? 8 : 3;
      }
    }
    if (hello.isRunning() && hello.time + dt >= hello.getClip().duration) hello.stop();
    const wave = hello.isRunning() ? 1 - MathUtils.smoothstep(hello.time, 3.64, 3.95) : 0;
    const step = MathUtils.damp(walk.weight, walking ? 1 : 0, 15, dt) * (1 - wave);
    hello.setEffectiveWeight(wave);
    walk.setEffectiveWeight(step);
    idle.setEffectiveWeight(1 - step - wave);
    mixer.update(reduced.matches ? 0 : dt);
    if (!reduced.matches && !walking && !wave) {
      const tilt = speech ? 0.055 * Math.sin(m.elapsed * 7) : 0;
      head.rotation.set(-0.11 - tilt, 0.035 * Math.sin(m.elapsed), 0.11 * Math.sin(m.elapsed * 1.3), "YXZ");
    }
  }, -0.5);

  return (
    <group ref={root} position={[stops[0][0], 0, stops[0][1]]} rotation-y={-0.42}>
      <primitive object={model} scale={2.92} dispose={null} />
      <Shadow position-y={0.06} scale={[2.2, 1.6, 1]} opacity={0.42} colorStop={0.16} />
      {/* A single hit volume avoids raycasting every animated vertex. */}
      <mesh
        position-y={1.38}
        visible={false}
        onClick={(event) => {
          if (!enabled || !root.current.visible || event.delta > 5) return;
          event.stopPropagation();
          onTalk();
        }}
      >
        <capsuleGeometry args={[0.77, 1.25, 4, 8]} />
      </mesh>
      <Html
        ref={tag}
        position={[0, 3.28, 0]}
        zIndexRange={[800, 100]}
        className="hall-kitten"
        calculatePosition={project}
      >
        <button
          type="button"
          disabled={!enabled}
          data-mobile={mobile}
          aria-label={tr("Orbit Kitten") + " · " + tr("Chat")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onTalk();
          }}
        >
          {speech && <bdi>{speech}</bdi>}
          <span>
            {tr("Orbit Kitten")}
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M7 4h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-6l-5 3v-3a4 4 0 0 1-3-4V8a4 4 0 0 1 4-4Z" />
              <path d="M8 11h.1m3.9 0h.1m3.9 0h.1" />
            </svg>
          </span>
        </button>
      </Html>
    </group>
  );
}

// A missing optional avatar should never keep guests out of the hall.
export default class HallKitten extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : (
      <Suspense fallback={null}>
        <Guide {...this.props} />
      </Suspense>
    );
  }
}
