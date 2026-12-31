import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CylinderCollider, CuboidCollider } from "@react-three/rapier";
import { Mesh, MeshStandardMaterial, Group } from "three";
import { Walker, type WalkerProps } from "../scenes/Walker";
import { dispose } from "../academy/kit";
import { columns, dais, terrace } from "./terrace";
import type { Classroom } from "./session";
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
export default function Agora({ teacher, ...player }: WalkerProps & { teacher: Classroom }) {
  const { typing, thirdPerson = false, open } = useSyncExternalStore(teacher.subscribe, teacher.snapshot);
  const scene = useMemo(terrace, []);
  useEffect(() => () => dispose(scene), [scene]);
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
      <Walker {...player} typing={typing} thirdPerson={thirdPerson} open={open} />
    </>
  );
}
