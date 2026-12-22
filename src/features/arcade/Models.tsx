import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Group, Shape } from "three";
import type { Piece, Prop } from "./contract";
import type { ArcadeSession } from "./session";

type XYZ = [number, number, number];
type Paint = { color: string; at?: XYZ; size?: XYZ; tilt?: XYZ; bright?: boolean };

function Ink({ color, bright }: Pick<Paint, "color" | "bright">) {
  return bright ? (
    <meshBasicMaterial color={color} toneMapped={false} side={DoubleSide} />
  ) : (
    <meshStandardMaterial color={color} roughness={0.7} toneMapped={false} />
  );
}
function Block({ at, size, tilt, ...paint }: Paint) {
  return (
    <mesh position={at} rotation={tilt} scale={size}>
      <boxGeometry />
      <Ink {...paint} />
    </mesh>
  );
}
function Bead({ at, size, tilt, ...paint }: Paint) {
  return (
    <mesh position={at} rotation={tilt} scale={size}>
      <icosahedronGeometry args={[0.5, 1]} />
      <Ink {...paint} />
    </mesh>
  );
}
function Halo({ r, y, color, tilt = [-Math.PI / 2, 0, 0] }: { r: number; y: number; color: string; tilt?: XYZ }) {
  return (
    <mesh position-y={y} rotation={tilt}>
      <torusGeometry args={[r, 0.034, 6, 32]} />
      <Ink color={color} bright />
    </mesh>
  );
}
const star = new Shape();
for (let i = 0; i < 10; i++) {
  const a = (i * Math.PI) / 5,
    r = i % 2 ? 0.198 : 0.422;
  if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  else star.moveTo(0, r);
}
star.closePath();
const extrusion = { depth: 0.08, bevelSize: 0.025, bevelThickness: 0.04, bevelSegments: 2 };

function Model({ model, color }: { model: Prop; color: string }) {
  switch (model) {
    case "box":
    case "parcel":
      return (
        <>
          <Block at={[0, 0.32, 0]} size={[0.67, 0.64, 0.67]} color={color} />
          <Block at={[0, 0.32, 0]} size={[0.12, 0.66, 0.68]} color="#ffebac" />
          <Block at={[0, 0.32, 0]} size={[0.68, 0.665, 0.12]} color="#ffebac" />
          <Block at={[0, 0.32, 0]} size={[0.685, 0.08, 0.685]} color="#743649" />
          <Block at={[0, 0.685, 0]} size={[0.18, 0.06, 0.18]} tilt={[0, 0.785, 0]} color="#ffe36c" bright />
        </>
      );
    case "seal":
      return (
        <>
          <Halo r={0.32} y={0.055} color={color} />
          <Block at={[0, 0.04, 0]} size={[0.24, 0.06, 0.24]} tilt={[0, 0.785, 0]} color={color} bright />
        </>
      );
    case "pylon":
      return (
        <>
          <Block at={[0, 0.36, 0]} size={[0.69, 0.74, 0.69]} color="#213053" />
          <Block at={[0, 0.62, 0]} size={[0.72, 0.12, 0.72]} color={color} bright />
          <Block at={[0, 0.8, 0]} size={[0.48, 0.15, 0.48]} color={color} />
          <Block at={[0, 0.86, 0]} size={[0.24, 0.08, 0.24]} color="#d7fcff" bright />
        </>
      );
    case "tree":
      return (
        <>
          <mesh position-y={0.38}>
            <cylinderGeometry args={[0.085, 0.16, 0.85, 7]} />
            <Ink color="#6e3e61" />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position-y={0.62 + i * 0.33}>
              <coneGeometry args={[0.59 - 0.115 * i, 0.91, 8]} />
              <Ink color={color} />
            </mesh>
          ))}
        </>
      );
    case "cactus":
    case "coral":
      return (
        <>
          <Bead at={[0, 0.56, 0]} size={[0.35, 1.25, 0.35]} color={color} />
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.26, 0.48 + s * 0.12, 0]}>
              <Bead size={[0.62, 0.22, 0.21]} color={color} />
              <Bead at={[s * 0.19, 0.23, 0]} size={[0.22, 0.63, 0.23]} color={color} />
              <Bead at={[s * 0.19, 0.54, 0]} size={[0.19, 0.16, 0.2]} color="#ffe783" />
            </group>
          ))}
        </>
      );
    case "planet":
      return (
        <>
          <Bead at={[0, 0.4, 0]} size={[0.72, 0.72, 0.72]} color={color} />
          <Halo r={0.61} y={0.4} color="#ffebb5" tilt={[1.12, 0.41, 0.28]} />
          <Bead at={[0.54, 0.62, -0.23]} size={[0.125, 0.125, 0.125]} color="white" bright />
        </>
      );
    case "rock":
      return (
        <>
          <mesh position-y={0.18} scale={[0.5, 0.57, 0.5]} rotation={[0.22, 0.15, 0.68]}>
            <dodecahedronGeometry />
            <Ink color={color} />
          </mesh>
          <mesh position={[0.25, 0.09, 0.24]} scale={[0.21, 0.21, 0.21]}>
            <icosahedronGeometry />
            <Ink color={color} />
          </mesh>
        </>
      );
    case "star":
      return (
        <mesh position-y={0.43} rotation={[-0.82, 0, 0.18]}>
          <extrudeGeometry args={[star, extrusion]} />
          <meshStandardMaterial color={color} emissive="#e56918" emissiveIntensity={0.66} toneMapped={false} />
        </mesh>
      );
    case "crystal":
      return (
        <>
          <mesh position-y={0.56} scale={[0.35, 0.55, 0.35]} rotation={[0, 0.36, 0]}>
            <octahedronGeometry />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.26} toneMapped={false} />
          </mesh>
          <Halo r={0.29} y={0.09} color="#ffffff" />
        </>
      );
    case "flag":
      return (
        <>
          <Block at={[-0.19, 0.51, 0]} size={[0.055, 1, 0.055]} color="#fff5e9" />
          <Block at={[0.066, 0.86, 0]} size={[0.51, 0.32, 0.1]} tilt={[-0.22, 0, 0]} color={color} bright />
          <Halo r={0.33} y={0.03} color={color} />
        </>
      );
    case "flower":
      return (
        <>
          {Array.from({ length: 6 }, (_, i) => (
            <group key={i} rotation-y={(i * Math.PI) / 3}>
              <Bead at={[0, 0.21, 0.236]} size={[0.28, 0.19, 0.47]} tilt={[-0.44, 0, 0]} color={color} />
            </group>
          ))}
          <Bead at={[0, 0.28, 0]} size={[0.34, 0.27, 0.34]} color="#ffdc64" />
        </>
      );
    case "fly":
      return (
        <>
          <Bead at={[0, 0.48, 0]} size={[0.34, 0.42, 0.46]} color={color} bright />
          {[-1, 1].map((s) => (
            <Bead
              key={s}
              at={[s * 0.275, 0.55, -0.05]}
              size={[0.42, 0.17, 0.56]}
              tilt={[-0.27, 0, s * 0.5]}
              color={color}
            />
          ))}
          <Halo r={0.32} y={0.08} color={color} />
        </>
      );
    case "crab":
      return (
        <>
          <Bead at={[0, 0.22, 0]} size={[0.68, 0.47, 0.57]} color={color} />
          {[-1, 1].map((s) => (
            <group key={s} position-x={0.16 * s}>
              <Bead at={[0, 0.41, 0.16]} size={[0.18, 0.18, 0.18]} color="white" />
              <Bead at={[0, 0.453, 0.22]} size={[0.09, 0.09, 0.09]} color="#131030" />
              <Bead at={[s * 0.26, 0.23, 0.18]} size={[0.32, 0.27, 0.26]} color={color} />
              <Block at={[s * 0.15, 0.08, -0.1]} size={[0.39, 0.1, 0.14]} tilt={[0, 0, -0.25 * s]} color={color} />
            </group>
          ))}
        </>
      );
    case "cone":
      return (
        <>
          <Block at={[0, 0.07, 0]} size={[0.78, 0.14, 0.78]} color="#ff5c36" />
          <mesh position-y={0.62}>
            <coneGeometry args={[0.39, 1.18, 8]} />
            <Ink color={color} />
          </mesh>
          <mesh position-y={0.55}>
            <cylinderGeometry args={[0.19, 0.26, 0.2, 8]} />
            <Ink color="#fff1d8" bright />
          </mesh>
        </>
      );
    case "fence":
      return (
        <>
          <Block at={[0, 0.2, 0]} size={[3.06, 0.4, 0.18]} color={color} bright />
          {Array.from({ length: 8 }, (_, i) => (
            <Block
              key={i}
              at={[(i - 3.5) * 0.37, 0.22, 0]}
              size={[0.14, 0.43, 0.193]}
              tilt={[0, 0, -0.47]}
              color="#7b3557"
            />
          ))}
        </>
      );
  }
}

export function Token({ piece, session }: { piece: Piece; session: ArcadeSession }) {
  const group = useRef<Group>(null);
  const moving = typeof piece.at === "function";
  const floating = ["planet", "star", "fly", "crystal"].includes(piece.model);
  useFrame(() => {
    const root = group.current;
    if (!root) return;
    const t = session.time;
    const p = typeof piece.at === "function" ? piece.at(t) : piece.at;
    root.position.set(p.x, (p.y ?? 0) + (floating ? 0.055 * Math.sin(t * 3.5 + p.x) : 0), p.z);
    if (floating) root.rotation.y = 0.21 * Math.sin(t * 2);
    if (moving) root.visible = p.x >= -0.8 && p.x <= (session.round?.width ?? 0) - 0.2;
  });
  return (
    <group ref={group} scale={piece.scale ?? 1} rotation-y={piece.mirror ? Math.PI : 0}>
      <Model model={piece.model} color={piece.color} />
    </group>
  );
}
