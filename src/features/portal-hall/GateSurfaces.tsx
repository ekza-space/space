import { tr } from "../../i18n";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { DoubleSide, PlaneGeometry, ShaderMaterial, UnsignedByteType, type Vector3Tuple } from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { isIslandGate } from "./islands";
import { gates, sensors, type Gate, type HallSession } from "./navigation";
import { IslandArch } from "./IslandArch";
import { surfaceFragment, surfaceVertex } from "./gatewayShaders";

// Local cross-sections of the kit's inner rims. The screens are elliptical,
// and offset from the walk triggers along the approach vector.
const large = [2.3, 6.4, 5.905, 1.68] as const;
const tunnel = [2.23, 4.92, 4.62, 0] as const;
const arch = [2.02, 4.69, 4.25, 0] as const;
const island = [2.67, 2.618, 2.856, 0] as const;
const rims = {
  Agora: island, Math: island, Piano: island, Chess: island, Isles: island, Omoba: island, Kids: island,
  Nightshift: [2.61, 2.86, 2.86, 0],
  Forest: large,
  Stellar: tunnel, Relay: tunnel,
  Reef: arch,
} as const;

function surface(id: Gate) {
  const { center, forward: f } = sensors[id];
  const [y, rx, ry, offset] = rims[id];
  const position: Vector3Tuple = [center[0]+f[0]*offset, y, center[2]+f[2]*offset];
  const scale: Vector3Tuple = [rx, ry, 1];
  return { id, position, scale, yaw: Math.atan2(-f[0], -f[2]), fragment: surfaceFragment(id) };
}
const portals = gates.map(surface);
const pier = portals.find(gate => gate.id === "Nightshift")!;
type Surface = ReturnType<typeof surface>;
type Clock = { value: number };

// One real planar reflection, only while visible and within walking distance.
// The shader interpolates into a procedural water surface farther away.
function Mirror({ mobile, time, daylight, gate }: { daylight: Clock; mobile: boolean; time: Clock; gate: Surface }) {
  const gl = useThree(s => s.gl);
  const mirror = useMemo(() => {
    const size = mobile ? 256 : 512;
    const reflector = new Reflector(new PlaneGeometry(2, 2), {
      textureWidth: size, textureHeight: size, multisample: 0, clipBias: .002,
      shader: {
        name: tr("ReefMirror"),
        uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null },
          reflectedMix: { value: 0 }, t: { value: 0 } },
        vertexShader: surfaceVertex, fragmentShader: gate.fragment,
      },
    });
    if (!gl.extensions.has("EXT_color_buffer_float")) reflector.getRenderTarget().texture.type = UnsignedByteType;
    reflector.name = gate.id;
    reflector.position.fromArray(gate.position);
    reflector.scale.fromArray(gate.scale);
    reflector.rotation.y = gate.yaw;
    const mat = reflector.material as ShaderMaterial;
    mat.defines.MIRROR = 1;
    mat.uniforms.t = time;
    mat.uniforms.daylight = daylight;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.toneMapped = false;
    mat.side = DoubleSide;
    mat.forceSinglePass = true;
    const reflect = reflector.onBeforeRender;
    let next = 0;
    reflector.onBeforeRender = (...args) => {
      const camera = args[2];
      const distance = camera.position.distanceTo(reflector.position);
      const [x,,z] = gate.position;
      const side = (camera.position.x-x)*Math.sin(gate.yaw)+(camera.position.z-z)*Math.cos(gate.yaw);
      const mix = side > 0 ? Math.min(1, (34-distance)/10) : 0;
      mat.uniforms.reflectedMix.value = Math.max(0, mix);
      if (mix <= 0) { next = 0; return; }
      const now = performance.now();
      if (now < next) return;
      next = now + 1000 / (mobile ? 15 : 30);
      reflect.call(reflector, ...args);
    };
    return reflector;
  }, [gate, gl, mobile, time, daylight]);
  useEffect(() => () => { mirror.geometry.dispose(); mirror.dispose(); }, [mirror]);
  return <primitive object={mirror}/>;
}

type Props = { daylight: Clock; mobile: boolean; session: HallSession; enabled: boolean };
export default function GateSurfaces({ daylight, mobile, session, enabled }: Props) {
  const { map } = useSyncExternalStore(session.subscribe, session.snapshot);
  const motion = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const uniforms = useMemo(() => ({ t: { value: 0 }, daylight }), [daylight]);
  useFrame((_, delta) => {
    if (!motion.matches && !map) uniforms.t.value += Math.min(delta, .1);
  });
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!enabled || map || e.delta > 5 || !e.uv) return;
    const id = e.object.name as Gate;
    const radius = Math.hypot(2*e.uv.x-1, 2*e.uv.y-1);
    if (radius > 1 || (radius < .48 && (id === "Stellar" || id === "Relay"))) return;
    e.stopPropagation();
    session.enter(id);
  };
  return <group visible={!map}>
    {portals.map(gate => {
      const { id, position, scale, yaw, fragment } = gate;
      return <group key={id}>
        {isIslandGate(id) && <IslandArch id={id} position={position} yaw={yaw}
          enter={() => { if (enabled && !map) session.enter(id); }}/>}
        <group onClick={click}>
        {id === "Reef" ? <Mirror daylight={daylight} mobile={mobile} gate={gate} time={uniforms.t}/> :
          <mesh name={id} position={position} rotation-y={yaw} scale={scale}>
            <planeGeometry args={[2, 2]}/>
            <shaderMaterial transparent toneMapped={false} depthWrite={false} side={DoubleSide} forceSinglePass
              uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={fragment}/>
          </mesh>}
      </group></group>;
    })}
    {/* The other arches already have frames in the hall model. */}
    <mesh position={pier.position}>
      <torusGeometry args={[pier.scale[0] + .1, .15, 10, 80]}/>
      <meshStandardMaterial color="#353844" metalness={.72} roughness={.34}/>
    </mesh>
  </group>;
}
