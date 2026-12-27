import { tr } from "../../i18n";
import { useEffect, useMemo, useSyncExternalStore, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Group, DoubleSide, PlaneGeometry, ShaderMaterial, UnsignedByteType, type Vector3Tuple } from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { isIslandGate } from "./islands";
import { gates, sensors, type Gate, type HallSession } from "./navigation";
import { GateSign, IslandArch } from "./IslandArch";
import { spillFragment, surfaceFragment, surfaceVertex } from "./gatewayShaders";

// Local cross-sections of the kit's inner rims. The screens are elliptical,
// and offset from the walk triggers along the approach vector.
const large = [2.3, 6.4, 5.905, 1.68] as const;
const tunnel = [2.23, 4.92, 4.62, 0] as const;
const arch = [2.02, 4.69, 4.25, 0] as const;
const island = [2.67, 2.618, 2.856, 0] as const;
const rims = {
  Agora: island, Math: island, Piano: island, Chess: island, Isles: island,
  Nightshift: [2.61, 2.86, 2.86, 0],
  Origin: [5.506, 4.2, 4.2, 0], Forest: large,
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

function Stardust({ time }: { time: Clock }) {
  const dust = useRef<Group>(null);
  const positions = useMemo(() => {
    const xyz = new Float32Array(126 * 3);
    for (let i = 0; i < 126; i++) {
      const a = i * 2.4,
        r = 4.7 + (1.93 * (i % 13)) / 13;
      xyz.set([r * Math.cos(a), r * Math.sin(a), 0.92 * Math.cos(i * 13.4)], 3 * i);
    }
    return xyz;
  }, []);
  useFrame(() => {
    dust.current!.rotation.z = time.value * 0.12;
  });
  return (
    <group position={[0, 5.51, 0]} ref={dust}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#b4a1ff"
          size={0.076}
          transparent
          opacity={0.88}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
      {[0, 1, 2, 3, 4, 5].map(i => {
        const a = (i * Math.PI) / 3;
        return (
          <mesh
            key={i}
            position={[5.68 * Math.cos(a), 5.68 * Math.sin(a), 0.1]}
            rotation-z={a + Math.PI / 2}
            scale={[0.17, 0.43, 0.17]}
          >
            <octahedronGeometry />
            <meshStandardMaterial color="#ffca65" emissive="#a74b0b" metalness={0.63} roughness={0.28} />
          </mesh>
        );
      })}
    </group>
  );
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
    const radius = Math.hypot(2*e.uv.x-1, (2*e.uv.y-1)*(id==="Origin" ? 1.15 : 1));
    if (radius > 1 || (radius < .48 && (id === "Stellar" || id === "Relay"))) return;
    e.stopPropagation();
    session.enter(id);
  };
  return <group visible={!map}>
    <Stardust time={uniforms.t} />
    <group onClick={e => {
      if (!enabled || map || e.delta > 5) return;
      e.stopPropagation();
      session.enter("Origin");
    }}>
      <GateSign id="Origin" />
    </group>
    {portals.map(gate => {
      const { id, position, scale, yaw, fragment } = gate;
      return <group key={id}>
        {isIslandGate(id) && <IslandArch id={id} position={position} yaw={yaw}
          enter={() => { if (enabled && !map) session.enter(id); }}/>}
        <group onClick={click}>
        {id === "Reef" ? <Mirror daylight={daylight} mobile={mobile} gate={gate} time={uniforms.t}/> :
          <mesh name={id} position={position} rotation-y={yaw} scale={scale}>
            <planeGeometry args={[2, id === "Origin" ? 2.3 : 2]}/>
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
    <mesh position={[0,.812,0]} rotation-x={-Math.PI/2} scale={[4.6,7.5,1]}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial transparent toneMapped={false} depthWrite={false}
        uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={spillFragment}/>
    </mesh>
  </group>;
}
