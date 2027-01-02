import { tr } from "../../i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import {
  BackSide,
  CanvasTexture,
  Matrix4,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
  type InstancedMesh,
} from "three";
import type { OrbitControls as Orbit } from "three-stdlib";
import { Player } from "../../components/player";
import type { PlayerPose } from "../../engine/types";
import { planets, renderArt, type Stroke } from "./model";
import { orb } from "./orb";
import Furniture from "./Furniture";
import HomeIsland from "../my-space/HomeIsland";
import { paintMural } from "../my-space/homeArt";
import type { PlanetSession } from "./session";

type Props = {
  nickname: string;
  session: PlanetSession;
  avatar: string;
  avatarHeightScale?: number;
  strictAvatar: boolean;
  enabled: boolean;
  onMovement: (pose: PlayerPose) => void;
};

function texture(canvas: HTMLCanvasElement) {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function Wall({ strokes, tint, home, open }: { strokes: Stroke[]; tint: string; home: boolean; open?: () => void }) {
  const canPaint = !!open && !strokes.length;
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 960;
    c.height = 540;
    return texture(c);
  }, []);
  useLayoutEffect(() => {
    renderArt(tex.image, strokes);
    if (home && !strokes.length) {
      paintMural(tex.image);
    } else if (!strokes.length) {
      const ctx = tex.image.getContext("2d")!;
      const gradient = ctx.createLinearGradient(0, 0, 960, 540);
      gradient.addColorStop(0, "#f6f4ff");
      gradient.addColorStop(1, "#ddf7ff");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 960, 540);
      ctx.fillStyle = "#7987b544";
      for (let y = 20; y < 540; y += 25) for (let x = 18; x < 960; x += 25) ctx.fillRect(x, y, 2, 2);
      ctx.textAlign = "center";
      ctx.fillStyle = "#414477";
      ctx.font = "bold 40px system-ui";
      ctx.fillText(canPaint ? tr("Tap to paint") : tr("A blank canvas"), 480, 290);
    }
    tex.needsUpdate = true;
  }, [strokes, tex, canPaint, home]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[0, 4.33, -6]}>
      <mesh position-z={-0.25}>
        <boxGeometry args={[10.73, 6.32, 0.38]} />
        <meshStandardMaterial color={home ? "#965334" : "#262b53"} metalness={home ? 0 : 0.48} />
      </mesh>
      <mesh position-z={-0.052}>
        <planeGeometry args={[10.44, 5.99]} />
        <meshBasicMaterial color={tint} />
      </mesh>
      <mesh
        onClick={(e) => {
          if (open && e.delta < 7) open();
        }}
      >
        <planeGeometry args={[10.24, 5.76]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

// One draw call for the posts and one for the luminous caps.
function Rail({ tint }: { tint: string }) {
  const posts = useRef<InstancedMesh>(null),
    caps = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const transform = new Matrix4();
    const scale = new Vector3();
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      const height = i % 3 === 0 ? 2 : 0.56;
      const x = Math.sin(a) * 11.83,
        z = Math.cos(a) * 11.83;
      transform
        .makeRotationY(a)
        .scale(scale.set(1, height, 1))
        .setPosition(x, height / 2, z);
      posts.current!.setMatrixAt(i, transform);
      caps.current!.setMatrixAt(i, transform.makeRotationY(a).setPosition(x, height, z));
    }
    for (const mesh of [posts.current!, caps.current!]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);
  return (
    <>
      <instancedMesh ref={posts} args={[undefined, undefined, 24]}>
        <boxGeometry args={[0.35, 1, 0.34]} />
        <meshStandardMaterial color="#353557" />
      </instancedMesh>
      <instancedMesh ref={caps} args={[undefined, undefined, 24]}>
        <boxGeometry args={[0.32, 0.12, 0.32]} />
        <meshBasicMaterial color={tint} />
      </instancedMesh>
    </>
  );
}

function Observatory({ id }: { id: number }) {
  const [, deep, light, ice] = planets[id - 1];
  const planet = useMemo(() => {
    const canvas = document.createElement("canvas");
    orb(canvas, id);
    return texture(canvas);
  }, [id]);
  useEffect(() => () => planet.dispose(), [planet]);
  const uniforms = useMemo(
    () => ({
      accent: {
        value: new Vector3(
          ...([0, 2, 4].map((i) => parseInt(deep.slice(i, i + 2), 16) / 255) as [number, number, number]),
        ),
      },
    }),
    [deep],
  );
  return (
    <>
      <mesh>
        <sphereGeometry args={[100, 48, 24]} />
        <shaderMaterial
          side={BackSide}
          depthWrite={false}
          uniforms={uniforms}
          vertexShader="varying vec3 vDir; void main(){vDir=position-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
          fragmentShader="varying vec3 vDir; uniform vec3 accent; void main(){
          vec3 p=normalize(vDir);
          float horizon=exp(-abs(p.y+.12)*4.8);
          vec3 c=mix(vec3(.025,.032,.105),accent*.61+vec3(.12,.06,.14),horizon);
          c+=vec3(.21,.12,.2)*exp(-abs(p.y+.075+.04*sin(p.x*5.))*24.);
          gl_FragColor=vec4(c,1.);
        }"
        />
      </mesh>
      <Stars radius={45} depth={38} count={2000} factor={3.5} saturation={0.4} fade speed={0.6} />
      <sprite position={[-15, 12, -29]} scale={[25, 17.86, 1]}>
        <spriteMaterial transparent map={planet} depthWrite={false} toneMapped={false} />
      </sprite>
      <hemisphereLight args={["#fffaff", "#a7b7fc", 1.75]} />
      <directionalLight position={[5, 10, 7]} intensity={2} />
      <pointLight position={[-5, 3, -4]} intensity={36} color={"#" + light} />
      <pointLight position={[5, 3, -4]} intensity={36} color={"#" + ice} />
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.35, 12]} position={[0, -0.35, 0]} />
        <CuboidCollider args={[5.45, 4, 0.25]} position={[0, 4, -6.2]} />
      </RigidBody>
      <mesh position-y={-0.37}>
        <cylinderGeometry args={[12, 11.7, 0.74, 96]} />
        <meshStandardMaterial color="#303961" metalness={0.25} />
      </mesh>
      {[2.9, 3.01, 7.3, 9.5, 11.6, 11.9].map((r, i) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.015}>
          <ringGeometry args={[r, r + (i === 4 ? 0.095 : 0.028), 128]} />
          <meshBasicMaterial color={"#" + (i % 2 ? light : ice)} transparent opacity={i >= 4 ? 0.98 : 0.42} />
        </mesh>
      ))}
      <Rail tint={"#" + ice} />
    </>
  );
}

function Studio({ session, avatar, nickname, avatarHeightScale, strictAvatar, enabled, onMovement }: Props) {
  const { spawn, strokes, room, panel, connected } = useSyncExternalStore(
    session.subscribe,
    session.snapshot,
  );
  const controls = useRef<Orbit>(null);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set);
  const follow = useMemo(() => new Vector3(0, 1.5, 4), []);
  const camera = useMemo(() => new PerspectiveCamera(56, 1, 0.08, 180), []);
  const target = useMemo<[number, number, number]>(() => [0, 3.55, 4], []);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [get, set, camera]);
  useLayoutEffect(() => {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    // Look through the spawn towards the centre of the mural, including
    // for visitors who arrive off to the side on a portrait screen.
    const yaw = Math.atan2(spawn[0], spawn[2] + 6);
    const distance = Math.min(20, Math.max(8.8, 11.55 / aspect - (spawn[2] + 6)));
    const height = distance * 0.325;
    camera.position
      .copy(controls.current?.target ?? new Vector3(...target))
      .add(new Vector3(Math.sin(yaw) * distance, height, Math.cos(yaw) * distance));
    controls.current?.update();
  }, [aspect, camera, target, spawn]);
  useFrame(() => {
    const orbit = controls.current;
    if (!orbit) return;
    camera.position.sub(orbit.target);
    orbit.target.copy(follow).y += 2.28;
    camera.position.add(orbit.target);
  }, -1);
  const playing = enabled && !panel;
  return (
    <>
      {session.invite ? <HomeIsland follow={follow} editing={panel === "furnish"} /> : <Observatory id={session.id} />}
      <Furniture session={session} />
      <Wall
        strokes={strokes}
        home={!!session.invite}
        tint={session.invite ? "#ffe9ba" : "#" + planets[session.id - 1][3]}
        open={playing && ((room?.mine && connected) || strokes.length) ? session.openWall : undefined}
      />
      <OrbitControls
        ref={controls}
        camera={camera}
        target={target}
        enabled={playing}
        enablePan={false}
        minDistance={4}
        maxDistance={21}
        minPolarAngle={0.48}
        maxPolarAngle={1.52}
      />
      <Player
        charName={nickname}
        nameScale={0.26}
        charPath={avatar}
        avatarHeightScale={avatarHeightScale}
        strictAvatar={strictAvatar}
        firstPerson={panel === "furnish"}
        spawnPosition={spawn}
        respawnRequest={spawn === session.initialSpawn ? 0 : 1}
        controlsEnabled={playing}
        followTarget={follow}
        onMovement={onMovement}
        fallResetY={-4}
      />
    </>
  );
}

export default function World(props: Props) {
  if (props.session.id) return <Studio {...props} />;
  return (
    <mesh>
      <sphereGeometry args={[70, 12, 8]} />
      <meshBasicMaterial side={BackSide} color="#090e22" />
    </mesh>
  );
}
