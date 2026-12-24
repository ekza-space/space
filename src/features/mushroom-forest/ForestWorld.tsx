import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider, useRapier } from "@react-three/rapier";
import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Vector3,
} from "three";
import type { OrbitControls as Orbit } from "three-stdlib";
import { resolveAvatarWorldHeight } from "../../engine/avatar/height";
import { Player } from "../../components/player";
import { bridge, creek, garden, terrain } from "./landscape";
import {
  glintFragment,
  glintVertex,
  paintFragment,
  paintVertex,
  skyFragment,
  skyVertex,
  waterFragment,
} from "./light";
import { ReturnGate } from "./ReturnGate";
import { Mushrooms } from "./Mushrooms";
import { Paint, tau, type Point } from "./paint";
import type { ForestSession } from "./session";
import { highlands, orchardTree, pine, woodland, type Tree } from "./trees";
import {
  bridgeHalf,
  bridgeWidth,
  deck,
  edge,
  ground,
  insideGate,
  lookout,
  onBridge,
  randomStream,
  riverZ,
  spawnAt,
} from "./valley";

type Props = {
  session: ForestSession;
  avatar: string;
  avatarHeightScale?: number;
  strictAvatar: boolean;
  enabled: boolean;
  leave: () => void;
};

function makeLights(lights: Point[]) {
  const pos: number[] = [],
    tint: number[] = [];
  for (const p of lights) {
    pos.push(...p);
    tint.push(1, 0.59, 0.08, 1.65);
  }
  const random = randomStream(189);
  for (let i = 0; i < 2100; i++) {
    const x = (random() - 0.5) * 123,
      z = (random() - 0.5) * 124;
    pos.push(x, ground(x, z) + 0.54 + random() ** 2 * 5.8, z);
    tint.push(0.85, 1, 0.39, random() * 0.23 + 0.095);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("light", new Float32BufferAttribute(tint, 4));
  return g;
}

function surface() {
  const trees = woodland();
  const grass = terrain(trees);
  const timber = bridge();
  const path = new Paint();
  for (let i = 0; i <= 14; i++) {
    const z = riverZ - bridgeHalf + i;
    const n = path.dot(-bridgeWidth, deck(z), z, 0);
    path.dot(bridgeWidth, deck(z), z, 0);
    if (i) path.quad(n - 2, n, n + 1, n - 1);
  }
  const land: [Float32Array, Uint32Array] = [
    grass.getAttribute("position").array as Float32Array,
    new Uint32Array(grass.getIndex()!.array),
  ];
  const span: [Float32Array, Uint32Array] = [new Float32Array(path.positions), new Uint32Array(path.indices)];
  return {
    trees,
    land,
    span,
    sky: highlands(),
    lights: makeLights(timber.lights),
    brook: creek(trees),
    details: [grass, garden(), timber.geometry],
  };
}

function sunlight() {
  return { time: { value: 0 }, pixelScale: { value: 1 }, player: { value: new Vector3() } };
}
type Sun = ReturnType<typeof sunlight>;
const leaves = { LEAVES: 1 },
  canopy = { CANOPY: 1, LEAVES: 1 },
  water = { WATER: 1 };

function Grove({ trees, species, uniforms }: { trees: Tree[]; species: number; uniforms: Sun }) {
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => (species < 3 ? orchardTree(species) : pine(species)), [species]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const grove = useMemo(() => trees.filter((t) => t.species === species), [species, trees]);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const tree = new Object3D();
    grove.forEach(({ x, y, z, angle, size }, i) => {
      tree.position.set(x, y, z);
      tree.scale.setScalar(size);
      tree.rotation.y = angle;
      tree.updateMatrix();
      mesh.setMatrixAt(i, tree.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [grove]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, grove.length]}>
      <shaderMaterial
        uniforms={uniforms}
        side={DoubleSide}
        defines={canopy}
        vertexShader={paintVertex}
        fragmentShader={paintFragment}
      />
    </instancedMesh>
  );
}

function Valley({ uniforms }: { uniforms: Sun }) {
  const { rapier } = useRapier();
  const world = useMemo(surface, []);
  // These buffers are supplied via geometry props, outside the fibre tree.
  useEffect(
    () => () => {
      for (const g of [world.sky, world.brook, world.lights, ...world.details]) g.dispose();
    },
    [world],
  );
  const friction = { friction: 0, frictionCombineRule: rapier.CoefficientCombineRule.Min };
  useFrame(({ clock, size, gl }) => {
    uniforms.time.value = clock.elapsedTime;
    uniforms.pixelScale.value = size.height * gl.getPixelRatio();
  });
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-100}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          uniforms={uniforms}
          depthWrite={false}
          depthTest={false}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
        />
      </mesh>
      {[world.sky, ...world.details].map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <shaderMaterial
            uniforms={uniforms}
            side={DoubleSide}
            defines={geometry === world.details[0] || geometry === world.details[1] ? leaves : undefined}
            vertexShader={paintVertex}
            fragmentShader={paintFragment}
          />
        </mesh>
      ))}
      <mesh geometry={world.brook}>
        <shaderMaterial
          uniforms={uniforms}
          defines={water}
          vertexShader={paintVertex}
          fragmentShader={waterFragment}
        />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <Grove key={i} species={i} trees={world.trees} uniforms={uniforms} />
      ))}
      <points geometry={world.lights}>
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          uniforms={uniforms}
          vertexShader={glintVertex}
          fragmentShader={glintFragment}
        />
      </points>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={world.land} {...friction} />
        <TrimeshCollider args={world.span} {...friction} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <CuboidCollider position={[s * edge, 16, 0]} args={[0.4, 22, edge]} {...friction} />
            <CuboidCollider position={[0, 16, s * edge]} args={[edge, 22, 0.4]} {...friction} />
          </group>
        ))}
        {world.trees.map((t, i) => (
          <CylinderCollider
            key={i}
            position={[t.x, t.y + 2.6, t.z]}
            args={[3, (t.species < 3 ? 0.83 : 0.34) * t.size]}
            {...friction}
          />
        ))}
      </RigidBody>
    </>
  );
}

function SunCrown({ uniforms, height }: { uniforms: Sun; height: number }) {
  const mesh = useRef<Mesh>(null);
  const crown = useMemo(() => {
    const b = new Paint();
    b.shape(
      [
        [0, 0, 0, 0.39, 0xf38a11],
        [0, 0.16, 0, 0.43, 0xffed73],
      ],
      16,
    );
    for (let i = 0; i < 7; i++) {
      const x = Math.sin((i * tau) / 7),
        z = Math.cos((i * tau) / 7);
      b.shape(
        [
          [x * 0.41, 0.12, z * 0.41, 0.18, 0xffb727],
          [x * 0.49, 0.46, z * 0.49, 0, 0xffec62],
        ],
        5,
      );
      b.blob(x * 0.49, 0.46, z * 0.49, 0.046, 0.056, 0.046, 0xffa70b, 0xfffead, 5);
    }
    return b.geometry();
  }, []);
  useEffect(() => () => crown.dispose(), [crown]);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    mesh.current.position.copy(uniforms.player.value);
    mesh.current.position.y += height - 1.08 + Math.sin(clock.elapsedTime * 2.1) * 0.058;
    mesh.current.rotation.y = clock.elapsedTime * 0.58;
  });
  return (
    <mesh ref={mesh} geometry={crown}>
      <shaderMaterial
        side={DoubleSide}
        uniforms={uniforms}
        vertexShader={paintVertex}
        fragmentShader={paintFragment}
      />
    </mesh>
  );
}

function Ranger({
  session,
  leave,
  enabled,
  avatar,
  strictAvatar,
  avatarHeightScale,
  uniforms,
}: Props & { uniforms: Sun }) {
  const orbit = useRef<Orbit>(null);
  const shadow = useRef<Mesh>(null);
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const canMove = enabled && !view.guide;
  const spawn = useMemo(() => spawnAt(view.start), [view.start]);
  // Keep the player's requested orbit separate from the rendered boom.
  // A steep bank can lift the camera without permanently changing zoom.
  const boom = useMemo(() => new PerspectiveCamera(), []);
  const camera = useMemo(() => new PerspectiveCamera(58, 1, 0.08, 330), []);
  const set = useThree((s) => s.set),
    get = useThree((s) => s.get);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const exiting = useRef(false);
  useLayoutEffect(() => {
    camera.aspect = aspect;
    // Keep both the meadow gate and the beginning of the trail in frame
    // on narrow phones, without resetting the player's zoom on rotation.
    const portrait = Math.min(86, Math.max(74, (360 / Math.PI) * Math.atan(0.41 / aspect)));
    camera.fov = aspect < 1 ? portrait : aspect > 1.9 ? 67 : 61;
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [set, get, camera]);
  useLayoutEffect(() => {
    boom.position.set(0, view.start === lookout ? 1.96 : 2.64, 8.2);
    orbit.current?.update();
    camera.position.fromArray(spawn).add(boom.position);
    camera.position.y += 1.85;
    camera.quaternion.copy(boom.quaternion);
  }, [camera, boom, spawn, view.start, view.trip]);
  function exit() {
    if (!canMove || exiting.current) return;
    exiting.current = true;
    leave();
  }
  return (
    <>
      <ReturnGate leave={exit} player={uniforms.player.value} />
      <OrbitControls
        ref={orbit}
        camera={boom}
        enabled={canMove}
        enablePan={false}
        rotateSpeed={0.65}
        minDistance={4.6}
        maxDistance={16}
        minPolarAngle={0.32}
        maxPolarAngle={1.64}
      />
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.63, 24]} />
        <meshBasicMaterial color="#301635" transparent opacity={0.29} depthWrite={false} />
      </mesh>
      {view.won && (
        <SunCrown
          uniforms={uniforms}
          height={avatar ? resolveAvatarWorldHeight({ avatarHeightScale }) : 3.25}
        />
      )}
      <Player
        charPath={avatar}
        strictAvatar={strictAvatar}
        avatarHeightScale={avatarHeightScale}
        followTarget={uniforms.player.value}
        speed={7.5}
        spawnPosition={spawn}
        spawnYaw={-Math.PI}
        respawnRequest={view.trip}
        fallResetY={-5}
        controlsEnabled={canMove}
        onPosition={(position) => {
          const controls = orbit.current;
          if (!controls) return;
          const { x, y, z } = uniforms.player.value;
          if (session.focus && canMove) {
            const aim = session.focus;
            session.focus = null;
            controls.setAzimuthalAngle(Math.atan2(x - aim.x, z - aim.z));
          }
          const offset = boom.position;
          const aimY = y + Math.min(1.85, 0.21 * offset.length());
          let dy = offset.y;
          for (const t of [0.32, 0.57, 0.8, 1]) {
            const h = ground(x + offset.x * t, z + offset.z * t);
            dy = Math.max(dy, (h + 1.55 - aimY) / t);
          }
          camera.position.set(x + offset.x, aimY + dy, z + offset.z);
          camera.lookAt(x, aimY, z);
          const bridge = onBridge(x, z) && y > deck(z);
          if (shadow.current) {
            const height = bridge ? deck(z) : Math.max(ground(x, z), 0);
            shadow.current.position.set(x, height + 0.069, z);
            const dx = bridge ? 0 : ground(x - 0.5, z) - ground(x + 0.5, z);
            const dz = bridge ? deck(z - 0.5) - deck(z + 0.5) : ground(x, z - 0.5) - ground(x, z + 0.5);
            shadow.current.quaternion.setFromUnitVectors(normal, up.set(dx, 1, dz).normalize());
          }
          if (!canMove) return;
          if (insideGate(position)) return exit();
          session.visit(position, controls.getAzimuthalAngle());
        }}
      />
    </>
  );
}
const up = new Vector3(),
  normal = new Vector3(0, 0, 1);
export default function ForestWorld(props: Props) {
  const sun = useMemo(sunlight, []);
  return (
    <>
      <hemisphereLight args={["#fff5df", "#c0d6bc", 1.86]} />
      <directionalLight position={[5, 9, -6]} color="#fff3ce" intensity={2.13} />
      <directionalLight position={[-3, 4, 6]} color="#c5edff" intensity={1.1} />
      <Valley uniforms={sun} />
      <Mushrooms session={props.session} uniforms={sun} />
      <Ranger {...props} uniforms={sun} />
    </>
  );
}
