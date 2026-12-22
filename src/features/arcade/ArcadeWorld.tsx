import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Color, Group, OrthographicCamera } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Character } from "../../components/character";
import type { Point, Round, Scene } from "./contract";
import type { ArcadeSession } from "./session";
import { Token } from "./Models";

type Props = {
  session: ArcadeSession;
  avatar: string;
  strictAvatar: boolean;
  avatarHeightScale?: number;
  enabled: boolean;
};

const pitch = Math.PI * 0.29;
const ratio = Math.sin(pitch);

function Lens({ session, round }: { session: ArcadeSession; round: Round }) {
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set);
  const camera = useMemo(() => {
    const next = new OrthographicCamera(-5, 5, 5, -5, 0.1, 90);
    next.position.set(0, 18 * Math.sin(pitch), 18 * Math.cos(pitch));
    next.lookAt(0, 0, 0);
    return next;
  }, []);
  const previous = useRef<DOMRect | undefined>(undefined);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [set, get, camera]);
  useFrame(({ size }) => {
    const rect = session.viewport;
    if (!rect?.width || !rect.height || rect === previous.current) return;
    previous.current = rect;
    const scale = Math.min(rect.width / (round.width + 0.5), rect.height / (round.depth * ratio + 1.34));
    const x = rect.left + rect.width / 2 - size.left;
    const y = rect.top + rect.height / 2 - size.top + 0.19 * scale;
    camera.left = -x / scale;
    camera.right = (size.width - x) / scale;
    camera.top = y / scale;
    camera.bottom = (y - size.height) / scale;
    camera.updateProjectionMatrix();
  });
  return null;
}

function Sky({ session }: { session: ArcadeSession }) {
  const uniforms = useMemo(
    () => ({
      shade: { value: new Color(session.game.background).convertLinearToSRGB() },
      glow: { value: new Color(session.game.accent).convertLinearToSRGB() },
      aspect: { value: 1 },
      time: { value: 0 },
    }),
    [session],
  );
  useFrame(({ size }) => {
    uniforms.aspect.value = size.width / size.height;
    uniforms.time.value = session.time;
  });
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        depthTest={false}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`varying vec2 v;void main(){v=position.xy;gl_Position=vec4(v,1.,1.);}`}
        fragmentShader={`
        varying vec2 v;
        uniform vec3 shade,glow;
        uniform float aspect,time;
        float hash(vec2 p){
          vec3 q=fract(p.xyx*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        void main(){
          vec2 p=v*vec2(aspect,1.);
          float radial=length(p);
          vec3 c=mix(vec3(.037,.058,.14),shade,.84*exp(-radial*.68)+.21*(1.-v.y));
          c+=glow*.135*exp(-length(p+vec2(.5,.7)));
          vec2 field=p*9.5;
          vec2 i=floor(field);
          float n=hash(i);
          vec2 star=abs(fract(field)-.13-.74*vec2(hash(i+8.),hash(i-11.)));
          float flicker=.75+.25*sin(time*2.7+n*23.);
          float dotSize=.009+.025*n;
          float shine=1.-smoothstep(.0,dotSize,length(star));
          if(n>.972)shine+=max(0.,1.-min(star.x,star.y)*35.-max(star.x,star.y)*7.);
          c+=mix(glow,vec3(1.),n)*shine*flicker*smoothstep(.45,.98,n);
          vec2 orbit=vec2(p.x,p.y*1.97+p.x*.32);
          float a=length(orbit);
          c+=glow*.115*(1.-smoothstep(.0,.004,abs(a-1.51)));
          c+=glow*.064*(1.-smoothstep(.0,.004,abs(a-1.65)));
          gl_FragColor=vec4(c,1.);
        }`}
      />
    </mesh>
  );
}

function Board({
  session,
  round,
  scene,
  enabled,
}: {
  session: ArcadeSession;
  round: Round;
  scene: Scene;
  enabled: boolean;
}) {
  const tile = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.115), []);
  useEffect(() => () => tile.dispose(), [tile]);
  const { width, depth, scenery } = round;
  const decorations = useRef<Group>(null);
  useFrame(() => {
    const rect = session.viewport;
    if (!rect || !decorations.current) return;
    const unit = Math.min(rect.width / (width + 0.5), rect.height / (depth * ratio + 1.34));
    const landscape = rect.width / unit >= width + 3.5;
    decorations.current.visible = landscape || rect.height / unit > depth * ratio + 3.34;
    decorations.current.children.forEach((group, i) => {
      const side = i ? 1 : -1;
      group.scale.setScalar(landscape ? 0.82 : 0.53);
      const x = landscape ? width * 0.5 + 1.13 : width * 0.27;
      const z = landscape ? 0.62 : depth * 0.5 + 1.27;
      group.position.set(
        (width - 1) / 2 + side * x,
        0.065 * Math.sin(session.time * 1.9 + side),
        (depth - 1) / 2 + side * z,
      );
    });
  });
  const { accent, background } = session.game;
  return (
    <>
      {scene.tiles.map(({ color, inset, hidden, depth: h = 0.32 }, i) =>
        hidden ? null : (
          <group key={i} position={[i % width, 0, Math.floor(i / width)]}>
            <mesh geometry={tile} scale={[0.976, h, 0.976]} position-y={-h / 2}>
              <meshStandardMaterial color={color ?? background} toneMapped={false} />
            </mesh>
            {inset && (
              <mesh geometry={tile} scale={[0.81, 0.017, 0.81]} position-y={0.002}>
                <meshStandardMaterial color={inset} transparent opacity={0.42} toneMapped={false} />
              </mesh>
            )}
            {i >= width * (depth - 1) && (
              <mesh geometry={tile} position-y={-h - 0.05} scale={[0.89, 0.16, 0.91]}>
                <meshStandardMaterial color={background} toneMapped={false} />
              </mesh>
            )}
          </group>
        ),
      )}
      <group ref={decorations}>
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position-y={-0.45}>
              <cylinderGeometry args={[0.85, 0.48, 0.83, 8]} />
              <meshStandardMaterial color={background} toneMapped={false} />
            </mesh>
            <mesh position-y={-0.06}>
              <cylinderGeometry args={[0.88, 0.89, 0.09, 8]} />
              <meshStandardMaterial color={accent} toneMapped={false} />
            </mesh>
            <Token
              session={session}
              piece={{
                key: "side",
                model: side < 0 ? scenery[0] : scenery[2],
                at: { x: 0, z: 0 },
                color: side < 0 ? scenery[1] : scenery[3],
                scale: 1.28,
              }}
            />
            <mesh position={[side * 0.77, 0.69, -1.48]} rotation={[0.18, 0.56, 0.4]}>
              <octahedronGeometry args={[0.29]} />
              <meshStandardMaterial color={accent} toneMapped={false} />
            </mesh>
            <mesh position={[-side * 0.24, -0.57, 1.42]} rotation={[0.33, 0.47, 0.55]}>
              <octahedronGeometry args={[0.17]} />
              <meshStandardMaterial color={accent} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
      {scene.pieces.map((piece) => (
        <Token key={piece.key} session={session} piece={piece} />
      ))}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[(width - 1) / 2, 0.025, (depth - 1) / 2]}
        onPointerDown={(e) => {
          if (!enabled || e.button !== 0) return;
          e.stopPropagation();
          session.input({ x: Math.floor(e.uv!.x * width), z: Math.floor((1 - e.uv!.y) * depth) });
        }}
      >
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
    </>
  );
}

function Actor({ session, avatar, strictAvatar, avatarHeightScale, point }: Props & { point: Scene["player"] }) {
  const root = useRef<Group>(null),
    body = useRef<Group>(null);
  const yaw = useRef(0);
  const last = useRef<Point | null>(null);
  const [walking, walk] = useState(false);
  const moving = useRef(false);
  const small = session.round?.width === 3;
  useFrame((_, delta) => {
    const group = root.current;
    if (!group || !body.current) return;
    const p = typeof point === "function" ? point(session.time) : point;
    if (!last.current) group.position.set(p.x, 0.012, p.z);
    else if (last.current.x !== p.x || last.current.z !== p.z)
      yaw.current = Math.atan2(p.x - last.current.x, p.z - last.current.z);
    last.current = p;
    const dx = p.x - group.position.x,
      dz = p.z - group.position.z;
    const distance = Math.hypot(dx, dz);
    const t = 1 - Math.exp(-18 * delta);
    group.position.x += dx * t;
    group.position.z += dz * t;
    body.current.position.y = (p.y ?? 0) + Math.min(1, distance) * 0.134;
    const active = distance > 0.048;
    if (!active) yaw.current *= Math.exp(-6 * delta);
    if (active !== moving.current) {
      moving.current = active;
      walk(active);
    }
  });
  return (
    <group ref={root}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.014}>
        <circleGeometry args={[0.335, 28]} />
        <meshBasicMaterial transparent opacity={0.38} color="#12172b" depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.019}>
        <ringGeometry args={[0.344, 0.39, 36]} />
        <meshBasicMaterial color="#fff7c8" toneMapped={false} />
      </mesh>
      <group ref={body}>
        <Character
          charPath={avatar}
          strictAvatar={strictAvatar}
          rotationRef={yaw}
          playerName=""
          avatarHeightScale={avatarHeightScale}
          avatarScale={(small ? 0.29 : 0.349) / Math.max(0.75, avatarHeightScale ?? 1)}
          animationState={walking ? "walk" : "idle"}
        />
      </group>
    </group>
  );
}

export default function ArcadeWorld(props: Props) {
  const { session, enabled } = props;
  const { scene, attempt } = useSyncExternalStore(session.subscribe, session.snapshot);
  const round = session.round;
  useFrame((_, delta) => {
    if (enabled && !document.hidden) session.advance(delta);
  });
  if (!scene || !round) return null;
  return (
    <>
      <Lens session={session} round={round} />
      <Sky session={session} />
      <hemisphereLight args={["#fff6ed", "#a4b1ff", 1.58]} />
      <directionalLight position={[-4, 8, 4]} color="#fff4d8" intensity={1.68} />
      <directionalLight position={[6, 3, -5]} color="#aedaff" intensity={1.32} />
      <group position={[-(round.width - 1) / 2, 0, -(round.depth - 1) / 2]}>
        <Board session={session} round={round} scene={scene} enabled={enabled} />
        <Actor key={attempt} {...props} point={scene.player} />
      </group>
    </>
  );
}
