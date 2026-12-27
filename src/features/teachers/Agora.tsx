import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { RigidBody, CylinderCollider, CuboidCollider } from "@react-three/rapier";
import { Mesh, MeshStandardMaterial, Group, Vector3, PerspectiveCamera } from "three";
import type { OrbitControls as Controls } from "three-stdlib";
import {
  DEFAULT_AVATAR_BODY,
  DEFAULT_FALLBACK_BODY,
  playerBodyGroundDistance,
} from "../../engine/player/PlayerController";
import { Player } from "../../components/player";
import { dispose, type XYZ } from "../academy/kit";
import { columns, dais, terrace } from "./terrace";
import type { Classroom } from "./session";
import type { PlayerPose } from "../../engine/types";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Horizon } from "./Horizon";

function Sculpture() {
  const root = useRef<Group>(null);
  useEffect(() => {
    const group = root.current!;
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      "/models/agora/socrates.glb",
      ({ scene }) => {
        if (cancelled) {
          dispose(scene);
          return;
        }
        scene.traverse((obj) => {
          if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
            obj.material.color.set("#dfd6c6");
            obj.material.roughness = 0.83;
            obj.material.metalness = 0.02;
          }
        });
        group.add(scene);
      },
      undefined,
      () => console.warn("Agora sculpture unavailable"),
    );
    return () => {
      cancelled = true;
      dispose(group);
      group.clear();
    };
  }, []);
  return <group ref={root} position={[0, 1.81, 0]} rotation-y={-0.23} scale={2.84} />;
}
function Oracle({ teacher }: { teacher: Classroom }) {
  const { busy, example, turns } = useSyncExternalStore(teacher.subscribe, teacher.snapshot);
  const orbit = useRef<Group>(null);
  const until = useRef(0);
  const activity = useRef(0);
  const { progress, turns: personal } = useSyncExternalStore(
    teacher.education.subscribe,
    teacher.education.snapshot,
  );
  const recent = personal[personal.length - 1],
    last = example ?? turns[turns.length - 1];
  const reduce = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    if (last || recent) until.current = performance.now() + 12000;
  }, [last?.id, last?.answer, recent?.id]);
  useFrame(({ clock }, dt) => {
    if (!orbit.current || reduce) return;
    const speaking = busy || progress === "running" || performance.now() < until.current;
    activity.current += ((speaking ? 1 : 0) - activity.current) * (1 - Math.exp(-dt * 3));
    orbit.current.rotation.y = 0.04 + activity.current * 0.56 * Math.sin(clock.elapsedTime * 1.1);
    orbit.current.rotation.z += dt * (0.036 + activity.current * 0.36);
  });
  return (
    <group
      position={dais}
      onClick={(e) => {
        if (e.delta < 6) {
          e.stopPropagation();
          teacher.open();
        }
      }}
    >
      <Sculpture />
      <group position={[0, 3.14, -1.23]}>
        <mesh>
          <torusGeometry args={[2.63, 0.036, 10, 160]} />
          <meshStandardMaterial color="#b6925f" roughness={0.5} metalness={0.42} emissive="#6f4a24" />
        </mesh>
        <group ref={orbit}>
          <mesh>
            <torusGeometry args={[2.54, 0.012, 8, 152, Math.PI * 1.77]} />
            <meshBasicMaterial color="#ffe0a6" toneMapped={false} />
          </mesh>
          <mesh position={[2.54, 0, 0]}>
            <sphereGeometry args={[0.054, 12, 10]} />
            <meshBasicMaterial color="#fff4d6" toneMapped={false} />
          </mesh>
        </group>
      </group>
      <pointLight color="#ffca87" position={[-1.85, 1.03, 1.26]} intensity={3.5} distance={5} />
    </group>
  );
}
type Props = {
  teacher: Classroom;
  avatar: string;
  nickname: string;
  enabled: boolean;
  strictAvatar: boolean;
  avatarHeightScale?: number;
  onMovement: (pose: PlayerPose) => void;
};
const spawn: XYZ = [0, 2, 7.1];
const target: XYZ = [0, 1.87, 7.1];
export default function Agora({
  teacher,
  avatar,
  nickname,
  enabled,
  strictAvatar,
  avatarHeightScale,
  onMovement,
}: Props) {
  const { typing, thirdPerson = false, open } = useSyncExternalStore(teacher.subscribe, teacher.snapshot);
  const scene = useMemo(terrace, []);
  const eyeBase = playerBodyGroundDistance(avatar ? DEFAULT_AVATAR_BODY : DEFAULT_FALLBACK_BODY);
  useEffect(() => () => dispose(scene), [scene]);
  const controls = useRef<Controls>(null),
    shadow = useRef<Group>(null);
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set),
    aspect = useThree((s) => s.size.width / s.size.height);
  const camera = useMemo(() => {
    const view = new PerspectiveCamera(54, 1, 0.05, 185);
    view.position.set(target[0], target[1], target[2] + 1);
    return view;
  }, []);
  const follow = useMemo(() => new Vector3(...spawn), []);
  const reduce = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const initialized = useRef(false);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [get, set, camera]);
  useLayoutEffect(() => {
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? Math.max(58, Math.min(83, 34 / aspect)) : 48;
    camera.updateProjectionMatrix();
  }, [aspect, camera]);
  useLayoutEffect(() => {
    const c = controls.current;
    if (!c) return;
    const dir = camera.position.clone().sub(c.target);

    const yaw = initialized.current ? Math.atan2(dir.x, dir.z) : 0;
    initialized.current = true;
    const distance = thirdPerson ? 5.75 : 0.065;
    camera.position
      .copy(c.target)
      .add(
        new Vector3(distance * Math.sin(yaw), thirdPerson ? 1.38 : -0.065 * 0.081, distance * Math.cos(yaw)),
      );
    c.update();
  }, [thirdPerson, camera]);
  useFrame(({ size }, dt) => {
    const c = controls.current;
    if (!c) return;
    camera.position.sub(c.target);
    c.target.copy(follow);
    c.target.y = (thirdPerson ? 2.45 : 1.88) + Math.max(0, follow.y - eyeBase);
    camera.position.add(c.target);
    if (shadow.current) shadow.current.position.set(follow.x, 0.032, follow.z);
    // Reframe the view without changing the walking direction when the reader opens.
    const sheet = size.width <= 700 && size.height >= 540;
    const inset = open && !sheet ? Math.min(size.width <= 920 ? 380 : 430, size.width) * 0.5 : 0;
    const lift = open && sheet ? Math.min(size.height * 0.34, 335) - size.height * 0.077 : 0;
    const current = camera.view?.offsetX ?? 0;
    const previousLift = camera.view?.offsetY ?? 0;
    if (
      Math.abs(inset - current) > 0.1 ||
      Math.abs(lift - previousLift) > 0.1 ||
      (camera.view?.enabled && (camera.view.width !== size.width || camera.view.height !== size.height))
    ) {
      const approach = (from: number, to: number) =>
        reduce || Math.abs(to - from) < 0.5 ? to : to + (from - to) * Math.exp(-dt * 10);
      camera.setViewOffset(
        size.width,
        size.height,
        approach(current, inset),
        approach(previousLift, lift),
        size.width,
        size.height,
      );
    } else if (camera.view?.enabled && !inset && !lift) camera.clearViewOffset();
  }, -1);
  const walking = enabled && !typing;
  return (
    <>
      <Horizon />
      <hemisphereLight args={["#d7e4f6", "#7c766c", 1.17]} />
      <directionalLight position={[7, 4.3, 1.4]} intensity={3.63} color="#ffe0b6" />
      <directionalLight position={[5, 3, -8]} intensity={3} color="#ffd298" />
      <directionalLight position={[-6, 4, 0]} intensity={0.44} color="#a6c2ea" />
      <primitive object={scene} dispose={null} />
      <Oracle teacher={teacher} />
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider position={[0, -0.47, 0]} args={[0.47, 13.43]} />
        {columns.map(([x, z], i) => (
          <CylinderCollider key={i} position={[x, 3, z]} args={[3, 0.7]} />
        ))}
        <CylinderCollider position={[0, 2.7, dais[2]]} args={[2.7, 1.42]} />
        <CuboidCollider position={[0, 2.86, dais[2] - 1.23]} args={[2.66, 2.86, 0.08]} />
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i * Math.PI) / 18;
          return (
            <CuboidCollider
              key={i}
              args={[1.24, 2.8, 0.15]}
              position={[13.27 * Math.sin(a), 2.8, 13.27 * Math.cos(a)]}
              rotation={[0, a, 0]}
            />
          );
        })}
      </RigidBody>
      <group ref={shadow} visible={thirdPerson}>
        <mesh rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.63, 28]} />
          <meshBasicMaterial color="#162039" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      </group>
      <OrbitControls
        ref={controls}
        camera={camera}
        target={target}
        enabled={walking}
        enablePan={false}
        minDistance={thirdPerson ? 3.5 : 0.065}
        maxDistance={thirdPerson ? 9 : 0.065}
        enableZoom={thirdPerson}
        minPolarAngle={0.32}
        maxPolarAngle={thirdPerson ? 1.62 : 2.86}
      />
      <Player
        charName={nickname}
        nameScale={0.15}
        firstPerson={!thirdPerson}
        charPath={avatar}
        avatarHeightScale={avatarHeightScale}
        strictAvatar={strictAvatar}
        spawnPosition={spawn}
        controlsEnabled={walking}
        followTarget={follow}
        onMovement={onMovement}
        fallResetY={-4}
      />
    </>
  );
}
