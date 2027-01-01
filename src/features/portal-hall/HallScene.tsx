import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider, useRapier } from "@react-three/rapier";
import {
  AgXToneMapping, Color, HemisphereLight, PointLight, DirectionalLight, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap,
  PerspectiveCamera, PMREMGenerator, Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gates, overhead, type HallSession } from "./navigation";
import { islandCollider, openBridges } from "./islands";
import { LightCycle } from "./lightCycle";
import { Theatre } from "../nativity/Theatre";
import { clearOfDisplay, stageCenter, stageDepth, stageX, type Season } from "./season";
import { MeadowScene } from "./MeadowScene";
import { IslandScenery } from "./IslandScenery";
import GateSurfaces from "./GateSurfaces";
import modelUrl from "./hall.glb?url";
import collisionUrl from "./collision.glb?url";

const HallResidents = import.meta.env.MODE === "characters" ? lazy(() => import("./HallResidents")) : null;
const HallKitten = import.meta.env.MODE === "guest" ? null : lazy(() => import("./HallKitten"));

type Props = { session: HallSession; enabled: boolean; followTarget: Vector3 };

type LightingProps = {
  mobile: boolean;
  session: HallSession;
  cycle: LightCycle;
  architecture: MeshStandardMaterial;
};

function lightingPalette(night: number, day: number, dusk: number) {
  const a = new Color(night), b = new Color(day), c = new Color(dusk);
  return (color: Color, light: number, warm: number) => color.copy(a).lerp(b, light).lerp(c, warm);
}
const skyColor = lightingPalette(0x91aeff, 0xfff2d4, 0xe9b8cb);
const groundColor = lightingPalette(0x64477e, 0xa2a585, 0x936287);
const keyColor = lightingPalette(0x94bcff, 0xffd692, 0xff9457);
const rimColor = lightingPalette(0x94aaff, 0xd5e6ff, 0x9696ff);
const fogColor = lightingPalette(0x222e56, 0xffedd4, 0xd18c85);
const mapColor = lightingPalette(0x101932, 0xd1deec, 0x63485f);

function Lighting({ mobile, session, cycle, architecture }: LightingProps) {
  const sky = useRef<HemisphereLight>(null);
  const rim = useRef<DirectionalLight>(null);
  const plaza = useRef<PointLight>(null);
  const background = useMemo(() => new Color(), []);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const started = useRef(false);
  const sun = useRef<DirectionalLight>(null);
  const scene = useThree(s => s.scene);
  const gl = useThree(s => s.gl);
  useLayoutEffect(() => {
    // Keep the look of EKZA-Play local to this scene. This renderer also
    // hosts the workshop and independent games, each with its own lighting.
    const { toneMapping, toneMappingExposure, shadowMap: shadows } = gl;
    const { enabled, type, autoUpdate } = shadows;
    const { environment, environmentIntensity, background } = scene;
    scene.background = null;
    gl.setClearAlpha(0);
    // The source is a studio light rig, with no high-frequency details.
    // Bake the reflections once and rebuild only after a context loss.
    const reflections = () => {
      const room = new RoomEnvironment();
      const generator = new PMREMGenerator(gl);
      const env = generator.fromScene(room, .04, .1, 100, { size: mobile ? 64 : 128 });
      room.dispose();
      generator.dispose();
      return env;
    };
    let env = reflections();
    scene.environment = env.texture;
    scene.environmentIntensity = .195;
    gl.toneMapping = AgXToneMapping;
    gl.toneMappingExposure = 1.07;
    shadows.enabled = true;
    shadows.type = PCFShadowMap;
    shadows.autoUpdate = false;
    const light = sun.current!;
    Object.assign(light.shadow.camera, { left: -85, right: 85, top: 88, bottom: -88, near: 5, far: 235 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.normalBias = .067;
    light.shadow.bias = -.00016;
    shadows.needsUpdate = true;
    const refresh = () => {
      env.dispose();
      env = reflections();
      scene.environment = env.texture;
      shadows.needsUpdate = true;
    };
    gl.domElement.addEventListener("webglcontextrestored", refresh);
    return () => {
      gl.domElement.removeEventListener("webglcontextrestored", refresh);
      gl.toneMapping = toneMapping;
      gl.toneMappingExposure = toneMappingExposure;
      Object.assign(shadows, { enabled, type, autoUpdate, needsUpdate: true });
      scene.background = background;
      scene.environment = environment;
      scene.environmentIntensity = environmentIntensity;
      env.dispose();
      light.shadow.dispose();
    };
  }, [gl, scene, mobile]);
  useFrame((_, dt) => {
    const { lightMode, map } = session.snapshot();
    cycle.update(lightMode, Date.now(), started.current && !reduced.matches ? 1 - Math.exp(-6 * dt) : 1);
    started.current = true;
    const day = cycle.daylight.value, warm = cycle.twilight.value;
    // Keep the baked shadow direction and reflection map. Change only the
    // incident light and exposure, even during sunrise and sunset.
    skyColor(sky.current!.color, day, warm);
    groundColor(sky.current!.groundColor, day, warm);
    keyColor(sun.current!.color, day, warm);
    rimColor(rim.current!.color, day, warm);
    sky.current!.intensity = .43 + .30 * day;
    sun.current!.intensity = 1.28 + 3.06 * day;
    rim.current!.intensity = .48 + .35 * day;
    plaza.current!.intensity = 22 * (1 - day);
    scene.environmentIntensity = .041 + .154 * day;
    gl.toneMappingExposure = .69 + .38 * day;
    architecture.emissiveIntensity = .26 + 1.38 * day;
    if (scene.fog) fogColor(scene.fog.color, day, warm);
    scene.background = map ? mapColor(background, day, warm) : null;
  }, -2);
  const size = mobile ? 1024 : 2048;
  return <>
    <hemisphereLight ref={sky} />
    <directionalLight ref={sun} position={[-45,61,-85]}
      castShadow shadow-mapSize-width={size} shadow-mapSize-height={size} />
    <directionalLight ref={rim} position={[41,31,53]} />
    <pointLight ref={plaza} color={0xffdbac} distance={15} position={[0,7,0]} />
  </>;
}

function Camera({ session, enabled, followTarget }: Props) {
  const { first, map, revision } = useSyncExternalStore(session.subscribe, session.snapshot);
  const get = useThree(s => s.get), set = useThree(s => s.set);
  const canvas = useThree(s => s.gl.domElement);
  const { width, height } = useThree(s => s.size);
  const camera = useMemo(() => new PerspectiveCamera(63, 1, .045, 620), []);
  const plan = useMemo(() => new OrthographicCamera(-1, 1, 1, -1, .1, 300), []);
  const controls = useRef<OrbitControls | undefined>(undefined);
  const heading = useRef({ revision: -1, yaw: 0 });
  useLayoutEffect(() => {
    const previous = get().camera;
    set({ camera: map ? plan : camera });
    return () => set({ camera: previous });
  }, [map, get, set, camera, plan]);
  useLayoutEffect(() => {
    const { wide, zoom, centerZ } = overhead(width, height);
    plan.position.set(0, 140, centerZ);
    plan.up.set(wide ? 1 : 0, 0, wide ? 0 : -1);
    plan.lookAt(0, 0, centerZ);
    Object.assign(plan, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2, zoom });
    plan.updateProjectionMatrix();
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 78 : 63;
    // Keep the avatar above the portal prompt and the centred thumb stick
    // on short portrait phones, without moving the first-person lens.
    const lift = !first && width < height ? Math.min(height*.09, 230 - height*.28) : 0;
    if (lift > 0) camera.setViewOffset(width, height, 0, lift, width, height);
    else camera.clearViewOffset();
  }, [camera, plan, width, height, map, first]);
  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, canvas);
    controls.current = orbit;
    orbit.enablePan = false;
    orbit.enableDamping = true;
    orbit.dampingFactor = .16;
    orbit.enableZoom = !first;
    orbit.minDistance = first ? .05 : 4;
    orbit.maxDistance = first ? .05 : 15;
    orbit.minPolarAngle = .13;
    orbit.maxPolarAngle = first ? Math.PI - .13 : Math.PI / 2 + .075;
    const yaw = heading.current.revision === revision ? heading.current.yaw : session.yaw;
    const pitch = first ? (session.snapshot().preview ? -.038 : -.094) : .16;
    const offset = new Vector3().setFromSphericalCoords(first ? .05 : 7.6, Math.PI / 2 - pitch, yaw);
    orbit.target.fromArray(session.position);
    orbit.target.y += first ? .39 : 1.48;
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
    return () => {
      heading.current = { revision, yaw: orbit.getAzimuthalAngle() };
      orbit.dispose();
      controls.current = undefined;
    };
  }, [camera, canvas, first, revision, session]);
  useLayoutEffect(() => {
    if (controls.current) controls.current.enabled = enabled && !map;
  }, [enabled, map, first, revision]);
  useFrame(() => {
    const orbit = controls.current;
    if (!orbit || map) return;
    camera.position.sub(orbit.target);
    orbit.target.copy(followTarget);
    orbit.target.y += first ? .39 : 1.48;
    camera.position.add(orbit.target);
    orbit.update();
  }, -1);
  return null;
}

function collider(node: Mesh, wall: boolean): [Float32Array, Uint32Array] {
  const p = node.geometry.attributes.position;
  const vertices = new Float32Array(p.array);
  // The walking demo has no jumps. Raise the invisible perimeter above
  // jump height, keeping the original floor and ramp triangles intact.
  if (wall) for (let i = 1; i < vertices.length; i += 3) if (vertices[i] > 2.7) vertices[i] = 5.5;
  const indices = new Uint32Array(node.geometry.index!.array);
  return [vertices, wall ? openBridges(vertices, indices) : indices];
}

function Shadow({ followTarget }: { followTarget: Vector3 }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    const { x, y, z } = followTarget;
    const top = .804 * Math.max(0, Math.min(1, (9.56 - Math.hypot(x, z)) / 1.86));
    ref.current!.position.set(x, top + .075, z);
    ref.current!.scale.setScalar(Math.max(.18, 1 - Math.max(0, y - top - 1.25) * .35));
  });
  return <mesh ref={ref} rotation-x={-Math.PI / 2}>
    <planeGeometry args={[2.1, 1.6]}/>
    <shaderMaterial transparent depthWrite={false}
      vertexShader="varying vec2 p; void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
      fragmentShader="varying vec2 p; void main(){gl_FragColor=vec4(.05,.14,.22,.32*(1.-smoothstep(.05,.5,length(p))));}" />
  </mesh>;
}

function DisplayBarriers({ session, season }: { session: HallSession; season: Season }) {
  const clear = () => clearOfDisplay(season, session.position[0], session.position[2]);
  const [active, setActive] = useState(clear);
  useFrame(() => {
    if (!active && clear()) setActive(true);
  });
  if (!active) return null;
  return <RigidBody type="fixed" colliders={false}>
    {season === "christmas"
      ? <CuboidCollider args={[stageX, 1.56, stageDepth]} position={[0, 2.36, stageCenter]} friction={0} />
      : <CylinderCollider args={[3, 2.48]} position={[0, 3.8, 0]} friction={0} />}
  </RigidBody>;
}

type HallSceneProps = Props & { guide?: { onTalk: () => void; speech?: string; hidden: boolean }; mobile: boolean; grassInstances: number; visibleGrass: number };

export default function HallScene({
  session, enabled, mobile, followTarget, guide, grassInstances, visibleGrass,
}: HallSceneProps) {
  const [model, physics] = useLoader(GLTFLoader, [modelUrl, collisionUrl], loader => loader.setMeshoptDecoder(MeshoptDecoder));
  const { rapier } = useRapier();
  const { season, story } = useSyncExternalStore(session.subscribe, session.snapshot);
  const colliders = useMemo(() => [
    collider(physics.nodes.Walkable as Mesh, false),
    collider(physics.nodes.Barriers as Mesh, true),
    islandCollider(),
  ], [physics]);
  const cycle = useMemo(() => new LightCycle(), [session]);
  useLayoutEffect(() => {
    model.scene.traverse(node => {
      if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
    });
  }, [model]);
  const click = (event: ThreeEvent<MouseEvent>) => {
    if (!enabled || event.delta > 5) return;
    event.stopPropagation();
    const marker = event.object.parent?.userData;
    if (marker?.role === "screen" && gates.includes(marker.id)) session.enter(marker.id);
  };
  return <>
    <Lighting mobile={mobile} session={session} cycle={cycle} architecture={model.materials.Architecture as MeshStandardMaterial} />
    <Camera session={session} enabled={enabled} followTarget={followTarget} />
    <primitive object={model.scene} dispose={null} onClick={click} />
    <IslandScenery />
    {HallKitten && guide && <Suspense fallback={null}>
      <HallKitten session={session} cycle={cycle} enabled={enabled && !guide.hidden} mobile={mobile} {...guide} />
    </Suspense>}
    {HallResidents && guide && <Suspense fallback={null}>
      <HallResidents session={session} cycle={cycle} enabled={enabled && !guide.hidden} mobile={mobile} />
    </Suspense>}
    <MeadowScene interactive={enabled} cycle={cycle} session={session} mobile={mobile} grassInstances={grassInstances} visibleGrass={visibleGrass} />
    <GateSurfaces daylight={cycle.daylight} session={session} enabled={enabled} mobile={mobile} />
    <RigidBody type="fixed" colliders={false}>
      {colliders.map((args, i) => <TrimeshCollider key={i} args={args} friction={0}
        frictionCombineRule={rapier.CoefficientCombineRule.Min} />)}
    </RigidBody>
    {season !== "meadow" && <DisplayBarriers key={season} session={session} season={season} />}
    <Shadow followTarget={followTarget} />
    {story && <Theatre story={story} mobile={mobile} />}
  </>;
}
