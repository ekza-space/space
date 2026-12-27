import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { RigidBody, TrimeshCollider, useRapier } from "@react-three/rapier";
import {
  AgXToneMapping, DirectionalLight, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap,
  PerspectiveCamera, PMREMGenerator, Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gates, overhead, type HallSession } from "./navigation";
import { islandCollider, openBridges } from "./islands";
import { MeadowScene } from "./MeadowScene";
import { IslandScenery } from "./IslandScenery";
import GateSurfaces from "./GateSurfaces";
import modelUrl from "./hall.glb?url";
import collisionUrl from "./collision.glb?url";

type Props = { session: HallSession; enabled: boolean; followTarget: Vector3 };

function Lighting({ mobile }: { mobile: boolean }) {
  const sun = useRef<DirectionalLight>(null);
  const scene = useThree(s => s.scene);
  const gl = useThree(s => s.gl);
  useLayoutEffect(() => {
    // Keep the look of EKZA-Play local to this scene. This renderer also
    // hosts the workshop and independent games, each with its own lighting.
    const { toneMapping, toneMappingExposure, shadowMap: shadows } = gl;
    const { enabled, type, autoUpdate } = shadows;
    const { environment, environmentIntensity } = scene;
    // The persistent renderer also hosts worlds with opaque backgrounds.
    // Reveal the hall viewport's sky gradient after returning from those.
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
      scene.environment = environment;
      scene.environmentIntensity = environmentIntensity;
      env.dispose();
      light.shadow.dispose();
    };
  }, [gl, scene, mobile]);
  const size = mobile ? 1024 : 2048;
  return <>
    <hemisphereLight args={[0xfff2d4, 0xa2a585, .73]} />
    <directionalLight ref={sun} color={0xffd692} intensity={4.34} position={[-45,61,-85]}
      castShadow shadow-mapSize-width={size} shadow-mapSize-height={size} />
    <directionalLight color={0xd5e6ff} intensity={.83} position={[41,31,53]} />
    <pointLight color={0x55ffea} intensity={46} distance={14} position={[0,4,1.4]} />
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

type HallSceneProps = Props & { mobile: boolean; grassInstances: number; visibleGrass: number };

export default function HallScene({
  session, enabled, mobile, followTarget, grassInstances, visibleGrass,
}: HallSceneProps) {
  const [model, physics] = useLoader(GLTFLoader, [modelUrl, collisionUrl], loader => loader.setMeshoptDecoder(MeshoptDecoder));
  const { rapier } = useRapier();
  const colliders = useMemo(() => [
    collider(physics.nodes.Walkable as Mesh, false),
    collider(physics.nodes.Barriers as Mesh, true),
    islandCollider(),
  ], [physics]);
  useLayoutEffect(() => {
    (model.materials.Architecture as MeshStandardMaterial).emissiveIntensity = 1.64;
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
    <Lighting mobile={mobile} />
    <Camera session={session} enabled={enabled} followTarget={followTarget} />
    <primitive object={model.scene} dispose={null} onClick={click} />
    <IslandScenery />
    <MeadowScene session={session} mobile={mobile} grassInstances={grassInstances} visibleGrass={visibleGrass} />
    <GateSurfaces session={session} enabled={enabled} mobile={mobile} />
    <RigidBody type="fixed" colliders={false}>
      {colliders.map((args, i) => <TrimeshCollider key={i} args={args} friction={0}
        frictionCombineRule={rapier.CoefficientCombineRule.Min} />)}
    </RigidBody>
    <Shadow followTarget={followTarget} />
  </>;
}
