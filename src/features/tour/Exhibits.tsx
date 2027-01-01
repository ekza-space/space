import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useHallAvatar } from "../portal-hall/useHallAvatar";

const tau = Math.PI * 2;
const mint = "#71ffe1";
const gold = "#ffc46b";
const violet = "#a684ff";
type Motion = { reduced: boolean };

function useMotion(reduced: boolean, update: (seconds: number, dt: number) => void) {
  const age = useRef(0);
  useFrame((_, delta) => {
    if (reduced) return;
    const dt = Math.min(delta, 0.06);
    age.current += dt;
    update(age.current, dt);
  });
}

// Collapse small machined details into a single draw for each material.
function batch(parts: [T.BufferGeometry, string][]) {
  const meshes = parts.map(([source, tint]) => {
    const geometry = source.index ? source.toNonIndexed() : source;
    const color = new T.Color(tint);
    const colors = new Float32Array(geometry.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    return geometry;
  });
  return mergeGeometries(meshes);
}

function useShape(create: () => T.BufferGeometry) {
  const geometry = useMemo(create, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

function dial() {
  const parts: [T.BufferGeometry, string][] = [];
  for (let i = 0; i < 72; i++) {
    const major = i % 6 === 0;
    const mark = new T.BoxGeometry(major ? 0.024 : 0.012, major ? 0.104 : 0.046, 0.022);
    parts.push([mark.translate(0, 1.518, 0).rotateZ((i * tau) / 72), major ? "#fff0c7" : "#b19665"]);
  }
  return batch(parts);
}

function Identity({ reduced }: Motion) {
  const { model, mixer } = useHallAvatar("/avatars/defaults/orbit.glb");
  const halo = useRef<T.Group>(null!);
  const orbit = useRef<T.Group>(null!);
  const marks = useShape(dial);
  useLayoutEffect(() => {
    // useHallAvatar provides private material clones, leaving the shared asset pristine.
    model.traverse((part) => {
      if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) return;
      const surface = part.material;
      surface.vertexColors = false;
      surface.color.set("#ffbc53");
      surface.emissive.set("#8f4216");
      surface.emissiveIntensity = 0.38;
      surface.metalness = 0.56;
      surface.roughness = 0.22;
      surface.needsUpdate = true;
    });
    mixer.update(0);
  }, [model, mixer]);
  useMotion(reduced, (t, dt) => {
    mixer.update(dt);
    halo.current.rotation.z = 0.16 * t;
    halo.current.rotation.y = Math.sin(0.55 * t) * 0.22;
    orbit.current.rotation.y = Math.sin(0.68 * t) * 0.6;
    orbit.current.position.y = 0.054 * Math.sin(2 * t);
  });
  return (
    <group position-y={1.695}>
      <group ref={halo} position-z={-0.48}>
        <mesh geometry={marks}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <mesh>
          <torusGeometry args={[1.425, 0.023, 8, 112]} />
          <meshStandardMaterial color={gold} emissive="#a36728" metalness={0.63} roughness={0.23} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation-z={(i * tau) / 3}>
            <mesh>
              <torusGeometry args={[1.603, 0.009, 6, 48, 1.55]} />
              <meshBasicMaterial color={mint} toneMapped={false} />
            </mesh>
            <mesh position-x={1.603}>
              <octahedronGeometry args={[0.067]} />
              <meshBasicMaterial color="#fff4cc" toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={orbit}>
        <primitive object={model} scale={0.309} dispose={null} />
      </group>
    </group>
  );
}

// Follow the sculpture's parametric surface so the inspector grid stays
// continuous across bends. Derivatives keep the wire width in screen pixels.
const sculptVertex = `
  varying vec2 grid;
  varying vec3 normalView;
  varying float height;
  void main() {
    grid = uv * vec2(84., 12.);
    normalView = normalMatrix * normal;
    height = position.y + 0.25 * position.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;
const sculptFragment = `
  uniform float scan;
  varying vec2 grid;
  varying vec3 normalView;
  varying float height;
  void main(){
    vec3 n = normalize(normalView);
    vec2 d = abs(fract(grid + .5) - .5) / max(fwidth(grid), vec2(.0001));
    float pixel = 1. - smoothstep(.16, 1.1, min(d.x, d.y));
    float rim = pow(1. - abs(n.z), 2.);
    vec3 a = vec3(.12,.026,.55), b = vec3(.38,.095,.85), c = vec3(.06,.78,.85);
    vec3 enamel = mix(mix(a, b, .5 + .5*n.x), c, smoothstep(.0,.97,n.y));
    float sheen = pow(max(dot(n,normalize(vec3(-.5,.7,.52))),0.),14.);
    enamel = enamel * (.42 + .58*max(.0,n.z)) + vec3(.67,.81,1.) * (rim + sheen);
    vec3 wires = vec3(.013,.029,.124) + vec3(.18,.95,.9) * (pixel*.82 + rim*.53);
    float h = height - scan;
    vec3 color = mix(enamel, wires, smoothstep(-.02,.02,h));
    color += vec3(.9,1.,.98) * (1.-smoothstep(.0,.046,abs(h)));
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
  }`;

function Studio({ reduced }: Motion) {
  const art = useRef<T.Group>(null!);
  const uniforms = useMemo(() => ({ scan: { value: 0.19 } }), []);
  useMotion(reduced, (t) => {
    uniforms.scan.value = 0.1 + 1.08 * Math.sin(t * 0.69);
    art.current.rotation.set(0.16 * Math.cos(0.55 * t), 0.32 * Math.sin(0.53 * t), 0.18 * t);
  });
  return (
    <group position-y={1.68}>
      <group ref={art}>
        <mesh>
          <torusKnotGeometry args={[0.835, 0.247, 168, 24, 2, 3]} />
          <shaderMaterial
            vertexShader={sculptVertex}
            fragmentShader={sculptFragment}
            uniforms={uniforms}
            toneMapped={false}
          />
        </mesh>
      </group>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation-z={(i * Math.PI) / 2}>
          <group position={[1.47, 1.47, -0.15]}>
            <mesh position-x={-0.159}>
              <boxGeometry args={[0.32, 0.014, 0.025]} />
              <meshBasicMaterial color={mint} toneMapped={false} />
            </mesh>
            <mesh position-y={-0.159}>
              <boxGeometry args={[0.014, 0.32, 0.025]} />
              <meshBasicMaterial color={mint} toneMapped={false} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.098, 0.098, 0.098]} />
              <meshBasicMaterial color="#c6fffa" toneMapped={false} />
            </mesh>
          </group>
        </group>
      ))}
      <group position={[-0.7, -1.03, 0.86]} rotation-z={-0.43}>
        <mesh>
          <boxGeometry args={[1.3, 0.018, 0.018]} />
          <meshBasicMaterial color={gold} toneMapped={false} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position-x={0.65 * side}>
            <sphereGeometry args={[0.065, 12, 8]} />
            <meshBasicMaterial color="#fff1bc" toneMapped={false} />
          </mesh>
        ))}
        <mesh>
          <boxGeometry args={[0.15, 0.15, 0.15]} />
          <meshStandardMaterial color={gold} emissive="#ad5105" />
        </mesh>
      </group>
    </group>
  );
}

// A cut stone with a table, two staggered crowns and a pointed pavilion.
function cutGem() {
  const vertices: number[] = [];
  const point = (i: number, r: number, y: number) => [
    Math.cos((tau * i) / 8) * r,
    y,
    Math.sin((tau * i) / 8) * r,
  ];
  for (let i = 0; i < 8; i++) {
    const top = point(i, 0.49, 0.61),
      next = point(i + 1, 0.49, 0.61);
    const left = point(i - 0.5, 0.96, 0.08),
      right = point(i + 0.5, 0.96, 0.08);
    vertices.push(
      0,
      0.61,
      0,
      ...next,
      ...top,
      ...top,
      ...next,
      ...right,
      ...left,
      ...top,
      ...right,
      ...left,
      ...right,
      0,
      -1.15,
      0
    );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

const sources = [gold, mint, "#6ca3ff", "#c992ff", "#ff8cbb"];
const strands = sources.map((tint, i) => {
  const angle = (tau * i) / sources.length + Math.PI / 2;
  const x = Math.cos(angle),
    y = Math.sin(angle);
  const position = new T.Vector3(x * 1.325, y * 1.325, Math.sin(2 * angle) * 0.42);
  const curve = new T.QuadraticBezierCurve3(
    position,
    new T.Vector3(x - 0.38 * y, y + 0.38 * x, 0.33),
    new T.Vector3()
  );
  return { tint, position, curve };
});

function Protocol({ reduced }: Motion) {
  const cage = useRef<T.Group>(null!);
  const stone = useRef<T.Group>(null!);
  const carriers = useRef<T.Group>(null!);
  const gem = useShape(cutGem);
  useMotion(reduced, (t) => {
    cage.current.rotation.z = t * 0.086;
    stone.current.rotation.y = t * 0.66;
    carriers.current.children.forEach((sphere, i) => {
      const progress = (0.37 * t + i * 0.27) % 1;
      strands[i].curve.getPoint(progress, sphere.position);
      sphere.scale.setScalar(Math.sin(Math.PI * progress));
    });
  });
  return (
    <group position-y={1.74}>
      <group ref={cage}>
        {strands.map(({ tint, position, curve }, i) => (
          <group key={i}>
            <mesh>
              <tubeGeometry args={[curve, 24, 0.013, 6, false]} />
              <meshBasicMaterial color={tint} toneMapped={false} />
            </mesh>
            <group position={position}>
              <mesh geometry={gem} rotation={[0.35, 0.17 * i, -0.19]} scale={0.227}>
                <meshStandardMaterial
                  color={tint}
                  emissive={tint}
                  emissiveIntensity={0.29}
                  metalness={0.3}
                  roughness={0.2}
                  flatShading
                />
              </mesh>
              <mesh>
                <torusGeometry args={[0.302, 0.01, 6, 40]} />
                <meshBasicMaterial color={tint} toneMapped={false} />
              </mesh>
            </group>
          </group>
        ))}
        <group ref={carriers}>
          {strands.map(({ curve }, i) => (
            <mesh key={i} position={curve.getPoint(0.3 + 0.068 * i)}>
              <sphereGeometry args={[0.058, 10, 8]} />
              <meshBasicMaterial color="#fffdeb" toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
      <group rotation={[0.33, 0, 0.11]}>
        <group ref={stone}>
          <mesh geometry={gem} scale={0.686}>
            <meshStandardMaterial
              color="#8f63fc"
              emissive="#5712ab"
              emissiveIntensity={0.59}
              metalness={0.28}
              roughness={0.17}
              flatShading
            />
          </mesh>
          <mesh geometry={gem} scale={0.693}>
            <meshBasicMaterial color="#e1cfff" wireframe transparent opacity={0.62} toneMapped={false} />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position-y={0.06}>
            <torusGeometry args={[0.715, 0.028, 8, 56]} />
            <meshStandardMaterial color={gold} emissive="#b5671b" roughness={0.2} metalness={0.58} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

const steel = "#506389";
const ink = "#111a33";
const fanX = [-0.953, 0, 0.953];

function serverFrame() {
  const parts: [T.BufferGeometry, string][] = [];
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) =>
    parts.push([new T.BoxGeometry(w, h, d).translate(x, y, z), color]);
  parts.push([new RoundedBoxGeometry(3, 0.99, 0.69, 2, 0.106), ink]);
  // Anodized faceplate, gold elbows and recessed heat sink.
  for (const side of [-1, 1]) {
    bar(2.94, 0.054, 0.084, 0, 0.456 * side, 0.327, steel);
    bar(2.2, 0.032, 0.08, -0.32, 0.419 * side, 0.326, gold);
    for (let i = 0; i < 12; i++) bar(0.064, 0.036, 0.52, side * (0.167 + i * 0.102), 0.495, -0.04, steel);
    for (let i = 0; i < 9; i++) bar(0.041, 0.045, 0.51, side * 1.5, -0.32 + i * 0.08, -0.025, steel);
    for (let i = 0; i < 2; i++) {
      const z = 0.144 - 0.333 * i;
      const path = new T.CatmullRomCurve3([
        new T.Vector3(1.38 * side, -0.22, z),
        new T.Vector3(1.565 * side, -0.145, z),
        new T.Vector3(1.565 * side, 0.438, z),
        new T.Vector3(1.39 * side, 0.568, z),
        new T.Vector3(0.84 * side, 0.568, z),
        new T.Vector3(0.73 * side, 0.425, z),
      ]);
      parts.push([new T.TubeGeometry(path, 26, 0.046, 8, false), gold]);
    }
    for (const x of [-1.426, 1.426]) {
      const bolt = new T.CylinderGeometry(0.036, 0.036, 0.021, 6).rotateX(Math.PI / 2);
      parts.push([bolt.translate(x, 0.366 * side, 0.357), "#bccbe2"]);
    }
  }
  for (const x of fanX) {
    const backing = new T.CylinderGeometry(0.409, 0.409, 0.026, 40).rotateX(Math.PI / 2);
    parts.push([backing.translate(x, 0, 0.344), "#050818"]);
    parts.push([new T.TorusGeometry(0.418, 0.03, 8, 48).translate(x, 0, 0.367), steel]);
  }
  return batch(parts);
}

function fan() {
  const parts: [T.BufferGeometry, string][] = [];
  const path = new T.Shape();
  path.moveTo(0.077, -0.008);
  path.bezierCurveTo(0.18, -0.045, 0.24, -0.11, 0.344, -0.145);
  path.bezierCurveTo(0.39, -0.07, 0.388, -0.018, 0.363, 0.029);
  path.bezierCurveTo(0.27, -0.02, 0.16, 0.065, 0.077, 0.055);
  path.closePath();
  for (let i = 0; i < 11; i++) {
    const blade = new T.ExtrudeGeometry(path, { depth: 0.012, bevelEnabled: false, curveSegments: 5 });
    parts.push([blade.rotateX(-0.17).rotateZ((i * tau) / 11), "#556a96"]);
  }
  parts.push([
    new T.CylinderGeometry(0.114, 0.112, 0.044, 28).rotateX(Math.PI / 2).translate(0, 0, 0.026),
    ink,
  ]);
  parts.push([new T.TorusGeometry(0.079, 0.012, 6, 24).translate(0, 0, 0.049), gold]);
  parts.push([new T.OctahedronGeometry(0.043).translate(0, 0, 0.05), "#c1d9ff"]);
  return batch(parts);
}

function serverLights() {
  const parts: [T.BufferGeometry, string][] = [];
  for (const x of fanX) {
    for (let i = 0; i < 3; i++) {
      const segment = new T.TorusGeometry(0.408, 0.012, 6, 19, 1.54);
      parts.push([segment.rotateZ((i * tau) / 3).translate(x, 0, 0.395), i === 2 ? violet : mint]);
    }
  }
  for (let i = 0; i < 6; i++) {
    parts.push([
      new T.BoxGeometry(0.061, 0.028, 0.028).translate(0.864 + i * 0.094, 0.455, 0.374),
      i === 5 ? gold : mint,
    ]);
  }
  return batch(parts);
}

function Compute({ reduced }: Motion) {
  const chassis = useShape(serverFrame);
  const accent = useShape(serverLights);
  const rotor = useShape(fan);
  const rack = useRef<T.Group>(null!);
  const wheels = useRef<Array<T.Mesh | null>>([]);
  useMotion(reduced, (t) => {
    rack.current.rotation.y = -0.23 + 0.14 * Math.sin(0.63 * t);
    rack.current.position.y = 1.69 + 0.06 * Math.sin(1.2 * t);
    wheels.current.forEach((wheel, i) => {
      if (wheel) wheel.rotation.z = (i % 2 === 0 ? -1 : 1) * t * 2.45;
    });
  });
  return (
    <group ref={rack} position-y={1.69} scale={0.98} rotation={[0.205, -0.23, -0.074]}>
      {[-1, 1].map((side, i) => (
        <group key={side} position-y={side * 0.638}>
          <mesh geometry={chassis}>
            <meshStandardMaterial vertexColors metalness={0.43} roughness={0.28} emissive="#090e1f" />
          </mesh>
          <mesh geometry={accent}>
            <meshBasicMaterial vertexColors toneMapped={false} />
          </mesh>
          {fanX.map((x, j) => (
            <mesh
              key={x}
              ref={(node) => {
                wheels.current[3 * i + j] = node;
              }}
              geometry={rotor}
              position={[x, 0, 0.396]}
            >
              <meshStandardMaterial vertexColors metalness={0.51} roughness={0.42} emissive="#0a1126" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Exhibit({ index, reduced = false }: { index: number; reduced?: boolean }) {
  switch (index) {
    case 1:
      return <Identity reduced={reduced} />;
    case 2:
      return <Studio reduced={reduced} />;
    case 3:
      return <Protocol reduced={reduced} />;
    case 4:
      return <Compute reduced={reduced} />;
    default:
      return null;
  }
}
