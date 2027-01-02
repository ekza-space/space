import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import type { Pose, Stop } from "./guideMotion";

// Both models use private material clones supplied by useHallAvatar. Slice
// their skinned vertices at the same world height, keeping feet on the pad.
export function useReveal(kitten: Object3D, orbit: Object3D) {
  const height = useMemo(() => ({ value: 4 }), []);
  useLayoutEffect(() => {
    const materials = new Set<MeshStandardMaterial>();
    for (const model of [kitten, orbit]) {
      model.traverse((part) => {
        if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
        const material = part.material;
        if (materials.has(material)) return;
        materials.add(material);
        material.onBeforeCompile = (shader) => {
          shader.uniforms.guideScan = height;
          shader.uniforms.guideSide = { value: model === kitten ? 1 : -1 };
          shader.vertexShader =
            "varying float guideY;\n" +
            shader.vertexShader.replace(
              "#include <project_vertex>",
              "#include <project_vertex>\n guideY = (modelMatrix * vec4(transformed, 1.)).y;"
            );
          shader.fragmentShader =
            "varying float guideY; uniform float guideScan, guideSide;\n" +
            shader.fragmentShader.replace(
              "#include <opaque_fragment>",
              `
              float edge = (guideScan - guideY) * guideSide;
              if (edge < 0.) discard;
              outgoingLight += vec3(.24, 1.8, 1.55) * (1. - smoothstep(.0, .13, edge));
              #include <opaque_fragment>
            `
            );
        };
        material.needsUpdate = true;
      });
    }
  }, [height, kitten, orbit]);
  return height;
}

export const scanHeight = (progress: number) => progress * 3.65 - 0.3;
const mint = new Color("#65ffe3"),
  gold = new Color("#ffd773"),
  rose = new Color("#ff649c");
const violet = new Color("#dec2ff"),
  ice = new Color("#efffff");
const tau = 2 * Math.PI;

function Tool({ blade }: { blade: boolean }) {
  return (
    <group>
      <mesh position-y={0.12}>
        <cylinderGeometry args={[0.045, 0.035, 0.7, 10]} />
        <meshStandardMaterial color="#383063" metalness={0.5} />
      </mesh>
      <mesh position-y={0.41}>
        <cylinderGeometry args={[0.078, 0.065, 0.14, 10]} />
        <meshStandardMaterial color="#ffbb42" />
      </mesh>
      {blade ? (
        <>
          <mesh position-y={0.43} scale={[0.26, 0.078, 0.091]}>
            <octahedronGeometry />
            <meshStandardMaterial color="#ffd36c" />
          </mesh>
          <mesh position-y={0.92} scale={[0.118, 0.65, 0.055]}>
            <octahedronGeometry />
            <meshStandardMaterial color="#7efced" emissive="#2681bc" flatShading />
          </mesh>
        </>
      ) : (
        <mesh position-y={0.61} scale={[0.093, 0.19, 0.093]}>
          <sphereGeometry args={[1, 12, 8]} />
          <meshStandardMaterial color="#52ffed" emissive="#038f80" />
        </mesh>
      )}
    </group>
  );
}

// A shared batch of lights for all cues. Positions live in the guide's
// local space, including the brush tip and blade anchored to the paw bone.
export function GuideEffects({
  stop,
  pose,
  hand,
}: {
  stop: Stop;
  pose: MutableRefObject<Pose | null>;
  hand: Object3D;
}) {
  const root = useRef<Group>(null!);
  const tool = useRef<Group>(null!);
  const points = useRef<InstancedMesh>(null!);
  const scratch = useMemo(() => new Object3D(), []);
  const rainbow = useMemo(() => new Color(), []);
  const tip = useMemo(() => new Vector3(), []);
  const trail = useMemo(() => Array.from({ length: 28 }, () => new Vector3()), []);
  const count = useRef(0);
  useFrame(() => {
    const p = pose.current;
    const mesh = points.current;
    const brush = stop === "studio",
      blade = stop === "omoba";
    const active = p && (stop === "identity" ? p.scan > 0 && p.scan < 1 : p.beat > 0);
    root.current.visible = !!active;
    if (!active || !p) {
      count.current = 0;
      return;
    }
    const { beat, t, swing } = p;
    let n = 0;
    function dot(x: number, y: number, z: number, r: number, color: Color) {
      scratch.position.set(x, y, z);
      scratch.scale.setScalar(r);
      scratch.updateMatrix();
      mesh.setMatrixAt(n, scratch.matrix);
      mesh.setColorAt(n++, color);
    }
    if (brush || blade) {
      const prop = tool.current;
      root.current.worldToLocal(hand.getWorldPosition(prop.position));
      prop.scale.setScalar(beat);
      prop.rotation.set(0.3, 0, blade ? -0.84 + swing * 0.68 : -0.38 + swing * 0.35);
      prop.localToWorld(tip.set(0, blade ? 1.55 : 0.78, 0));
      root.current.worldToLocal(tip);
      const used = (count.current = Math.min(count.current + 1, trail.length));
      for (let i = used - 1; i > 0; i--) trail[i].copy(trail[i - 1]);
      trail[0].copy(tip);
      for (let i = 0; i < used; i++) {
        const v = trail[i];
        const radius = (1 - i / trail.length) * beat * (blade ? 0.047 : 0.062);
        dot(v.x, v.y, v.z, radius, blade ? mint : rainbow.setHSL((t * 0.3 + i * 0.017) % 1, 1, 0.67));
      }
    } else if (stop === "identity") {
      const y = scanHeight(p.scan);
      for (let i = 0; i < 72; i++) {
        const a = (i * tau) / 72 + t * 1.8;
        dot(1.09 * Math.cos(a), y, 0.86 * Math.sin(a), i % 6 ? 0.026 : 0.057, i % 6 ? mint : gold);
      }
    } else if (stop === "community") {
      const size = (0.026 + 0.002 * Math.sin(t * 7)) * beat;
      for (let i = 0; i < 46; i++) {
        const a = (i * tau) / 46;
        const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
        dot(16 * size * Math.sin(a) ** 3, 1.15 + size * y, 0.85, 0.046 * beat, i % 9 ? rose : ice);
      }
    } else if (stop === "compute") {
      for (let i = -7; i <= 7; i++) {
        const h = 1 + Math.round(3 * (1 - Math.abs(i / 8)) * (0.5 + 0.5 * Math.sin(9 * t - i)));
        for (let j = -h; j <= h; j++)
          dot(i * 0.087, 1.02 + j * 0.066, 0.72, 0.031 * beat, Math.abs(j) === h ? violet : mint);
      }
    } else if (stop === "protocol") {
      for (let i = 0; i <= 36; i++) {
        const f = i / 36;
        dot(
          1.54 * (f - 0.5),
          1.13 + 0.16 * Math.sin(3 * t) * (2 * f - 1),
          0.65,
          beat * (i % 12 ? 0.021 : 0.094),
          i % 12 ? ice : gold
        );
      }
      dot(
        1.54 * (((t * 0.65) % 1) - 0.5),
        1.13 + 0.16 * Math.sin(3 * t) * (2 * ((t * 0.65) % 1) - 1),
        0.69,
        beat * 0.067,
        mint
      );
    } else if (stop === "github") {
      for (let i = -8; i <= 8; i++) {
        const y = i / 8;
        const gap = 0.22 + 0.33 * beat - 0.25 * Math.abs(y);
        for (const sign of [-1, 1]) dot(sign * gap, 1.03 + y * 0.24, 0.74, 0.031 * beat, violet);
        dot(y * 0.115, 1.03 + y * 0.32, 0.74, 0.028 * beat, ice);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <group ref={root} visible={false}>
      <group ref={tool}>{(stop === "studio" || stop === "omoba") && <Tool blade={stop === "omoba"} />}</group>
      <instancedMesh ref={points} args={[undefined, undefined, 144]} frustumCulled={false}>
        <planeGeometry args={[6, 6]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          toneMapped={false}
          vertexShader={`
            varying vec2 offset;
            varying vec3 tint;
            void main() {
              offset = position.xy;
              tint = instanceColor;
              vec4 center = modelViewMatrix * instanceMatrix[3];
              center.xy += offset * length(instanceMatrix[0].xyz);
              gl_Position = projectionMatrix * center;
            }
          `}
          fragmentShader={`
            varying vec2 offset;
            varying vec3 tint;
            void main() {
              float d = length(offset);
              float core = 1. - smoothstep(.7, 1.15, d);
              float halo = .36 * (1. - smoothstep(.45, 3., d));
              gl_FragColor = vec4(tint + .18 * (1. - smoothstep(.0, .75, d)), max(core, halo));
              #include <colorspace_fragment>
            }
          `}
        />
      </instancedMesh>
    </group>
  );
}
