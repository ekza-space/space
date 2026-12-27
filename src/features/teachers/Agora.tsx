import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { RigidBody, CylinderCollider, CuboidCollider } from "@react-three/rapier";
import { BackSide, Group, Vector3, PerspectiveCamera } from "three";
import type { OrbitControls as Controls } from "three-stdlib";
import { Player } from "../../components/player";
import { dispose, Kit, type XYZ } from "../academy/kit";
import { columns, plinth, dais, terrace } from "./terrace";
import type { Classroom } from "./session";
import type { PlayerPose } from "../../engine/types";
const gold = "#e9a443",
  armor = "#204862",
  light = "#91fff7",
  dark = "#13233c";
function automaton() {
  const k = new Kit();
  k.cyl([0, 1.51, 0], 0.4, 1.55, armor, 0.87, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    k.bar(
      [0.42 * Math.sin(a), 2.15, 0.42 * Math.cos(a)],
      [0.84 * Math.sin(a), 0.75, 0.84 * Math.cos(a)],
      0.022,
      gold,
      0.04,
      7,
      1,
    );
  }
  for (const [y, r] of [
    [0.72, 0.87],
    [0.88, 0.83],
    [2.24, 0.51],
    [2.8, 0.55],
  ])
    k.cyl([0, y, 0], r, 0.09, gold, r + 0.017, 12, 1);
  k.cyl([0, 2.52, 0], 0.65, 0.61, armor, 0.39, 10);
  k.ball([0, 2.63, 0.589], [0.16, 0.19, 0.075], light, 1, 2);
  k.cyl([0, 3, 0], 0.18, 0.36, gold, 0.22, 10, 1);
  k.ball([0, 3.43, 0], [0.54, 0.6, 0.51], dark, 2);
  k.ring([0, 3.43, -0.29], 0.82, 0.046, gold, [0, 0, 0], 1);
  k.ring([0, 3.43, -0.29], 0.92, 0.013, light, [0, 0, 0], 2);
  for (let i = 0; i < 17; i++) {
    const a = (i - 8) * 0.21;
    k.bar(
      [0.88 * Math.sin(a), 3.43 + 0.88 * Math.cos(a), -0.3],
      [1.04 * Math.sin(a), 3.43 + 1.04 * Math.cos(a), -0.3],
      0.038,
      gold,
      0.01,
      6,
      1,
    );
  }
  for (const s of [-1, 1]) {
    k.ball([s * 0.199, 3.429, 0.46], [0.052, 0.124, 0.04], light, 1, 2);
    k.ball([s * 0.51, 3.44, 0], [0.11, 0.22, 0.21], gold, 1, 1);
    k.bar([s * 0.51, 3.55, 0.14], [0, 3.63, 0.504], 0.055, gold, 0.043, 7, 1);
  }
  const body = k.finish();
  const arms = [-1, 1].map((side) => {
    const upper = new Kit(),
      fore = new Kit();
    upper.ball([0, 0, 0], [0.28, 0.27, 0.25], gold, 1, 1);
    upper.cyl([0, -0.409, 0], 0.18, 0.65, armor, 0.13, 10);
    fore.ball([0, 0, 0], [0.166, 0.177, 0.167], gold, 1, 1);
    fore.cyl([0, -0.36, 0], 0.17, 0.57, armor, 0.107, 9);
    fore.cyl([0, -0.64, 0], 0.16, 0.13, gold, 0.14, 10, 1);
    fore.ball([0, -0.84, 0], [0.188, 0.24, 0.093], gold, 1, 1);
    for (let i = -1; i <= 2; i++)
      fore.bar(
        [(i - 0.5) * 0.084, -0.9, 0],
        [(i - 0.5) * 0.113, -1.17 + 0.04 * Math.abs(i), 0.053],
        0.045,
        gold,
        0.034,
        6,
        1,
      );
    fore.bar([-side * 0.127, -0.79, 0], [-side * 0.29, -0.94, 0.04], 0.053, gold, 0.041, 6, 1);
    const shoulder = upper.finish(),
      elbow = fore.finish();
    shoulder.position.set(0.66 * side, 2.72, 0);
    elbow.position.y = -0.78;
    shoulder.add(elbow);
    body.add(shoulder);
    return { shoulder, elbow, side };
  });
  return { body, arms };
}
function Oracle({ teacher }: { teacher: Classroom }) {
  const { busy, example, turns } = useSyncExternalStore(teacher.subscribe, teacher.snapshot);
  const { body, arms } = useMemo(automaton, []);
  const until = useRef(0);
  const { progress, turns: personal } = useSyncExternalStore(
    teacher.education.subscribe,
    teacher.education.snapshot,
  );
  const recent = personal[personal.length - 1];
  const last = example ?? turns[turns.length - 1];
  const reduce = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => () => dispose(body), [body]);
  useEffect(() => {
    until.current = last ? performance.now() + Math.min(19000, 4000 + last.answer.length * 29) : 0;
  }, [last?.id, last?.answer]);
  useEffect(() => {
    if (recent) until.current = performance.now() + Math.min(19000, 4000 + recent.answer.length * 29);
  }, [recent?.id]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      active = !reduce && (busy || progress === "running" || performance.now() < until.current);
    body.position.y = reduce ? 0 : 0.055 * Math.sin(t * 1.6);
    body.rotation.y = reduce ? 0 : 0.12 * Math.sin(t * 0.73);
    for (const { shoulder, elbow, side } of arms) {
      const amount = active ? 0.62 + 0.38 * Math.sin(t * 2.35 + side * 1.3) : 0;
      const ease = 1 - Math.exp(-7 * dt);
      shoulder.rotation.z += (side * (0.29 + amount * 0.82) - shoulder.rotation.z) * ease;
      shoulder.rotation.x += (-0.22 - amount * 0.43 - shoulder.rotation.x) * ease;
      elbow.rotation.x += (-0.41 - amount * 1.55 - elbow.rotation.x) * ease;
    }
  });
  return (
    <group
      position={dais}
      rotation-y={-0.21}
      onClick={(e) => {
        if (e.delta < 6) {
          e.stopPropagation();
          teacher.open();
        }
      }}
    >
      <primitive object={body} dispose={null} />
      <pointLight color={light} position={[0, 2.6, 0.89]} intensity={busy ? 3 : 1.6} distance={3} />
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
const spawn: XYZ = [0, 1.33, 6.35];
const target: XYZ = [0, 2.1, 6.35];
export default function Agora({
  teacher,
  avatar,
  nickname,
  enabled,
  strictAvatar,
  avatarHeightScale,
  onMovement,
}: Props) {
  const { typing } = useSyncExternalStore(teacher.subscribe, teacher.snapshot);
  const scene = useMemo(terrace, []);
  useEffect(() => () => dispose(scene), [scene]);
  const controls = useRef<Controls>(null),
    shadow = useRef<Group>(null);
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set),
    aspect = useThree((s) => s.size.width / s.size.height);
  const camera = useMemo(() => new PerspectiveCamera(54, 1, 0.08, 185), []);
  const follow = useMemo(() => new Vector3(...spawn), []);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [get, set, camera]);
  useLayoutEffect(() => {
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? 66 : 54;
    camera.updateProjectionMatrix();
    camera.position
      .copy(controls.current?.target ?? new Vector3(...target))
      .add(new Vector3(0, 2.04, aspect < 0.9 ? 9 : 6.7));
    controls.current?.update();
  }, [camera, aspect]);
  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    camera.position.sub(c.target);
    c.target.copy(follow).y += 0.72;
    camera.position.add(c.target);
    if (shadow.current) shadow.current.position.set(follow.x, 0.032, follow.z);
  }, -1);
  const walking = enabled && !typing;
  return (
    <>
      <mesh>
        <sphereGeometry args={[110, 48, 32]} />
        <shaderMaterial
          side={BackSide}
          depthWrite={false}
          vertexShader="varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
          fragmentShader={`varying vec3 v;void main(){
      vec3 p=normalize(v);
      float d=distance(p,normalize(vec3(.32,.23,-1.)));
      vec3 c=mix(vec3(1.,.51,.27),vec3(.11,.24,.55),smoothstep(.0,.44,p.y));
      c=mix(c,vec3(.03,.055,.23),smoothstep(.36,.9,p.y));
      c+=vec3(.95,.56,.27)*exp(-9.*d)+vec3(1.,.8,.49)*(1.-smoothstep(.073,.075,d));
      gl_FragColor=vec4(c,1.);
     }`}
        />
      </mesh>
      <Stars radius={66} depth={22} count={1400} factor={3} saturation={0.3} fade />
      <fog attach="fog" args={["#eda981", 22, 74]} />
      <hemisphereLight args={["#ffe9d0", "#968bc5", 1.77]} />
      <directionalLight position={[8, 9, 3]} intensity={2.25} color="#ffdaad" />
      <directionalLight position={[-6, 4, -6]} intensity={1.84} color="#99bbff" />
      <primitive object={scene} dispose={null} />
      <Oracle teacher={teacher} />
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider position={[0, -0.47, 0]} args={[0.47, 13.43]} />
        {columns.map(([x, z], i) => (
          <CylinderCollider key={i} position={[x, 3, z]} args={[3, 0.7]} />
        ))}
        {[plinth, dais].map(([x, , z], i) => (
          <CylinderCollider key={i} position={[x, 1.78, z]} args={[1.8, 1.4]} />
        ))}
        {[-1, 1].flatMap((s) =>
          [-5, 1.9, 6.8, -4, 3.2].map((z) => (
            <CylinderCollider
              key={s + "-" + z}
              position={[s * (z === -4 || z === 3.2 ? 5.87 : z > 6 ? 8.1 : 9), 1.2, z]}
              args={[1.2, 0.6]}
            />
          )),
        )}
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
      <group ref={shadow}>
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
        minDistance={3.8}
        maxDistance={13}
        minPolarAngle={0.32}
        maxPolarAngle={1.52}
      />
      <Player
        charName={nickname}
        nameScale={0.23}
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
