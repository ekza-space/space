// Port of wotori/piano components/GrandPiano/Scene.tsx. The host owns the canvas and lighting.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  PIANO_KEYS,
  KEY_TOP_Y,
  KEY_BACK_Z,
  WHITE_WIDTH,
  BLACK_WIDTH,
  WHITE_LENGTH,
  BLACK_LENGTH,
} from "./keyboard";

const PRESSED = new THREE.Color(0xffbb27),
  HINT = new THREE.Color(0x16e9b4),
  IDLE = new THREE.Color("#5d5140");
type SceneProps = {
  activeMidis: readonly number[];
  hintMidis?: readonly number[];
  onPress: (midi: number, token: string) => void;
  onRelease: (token: string) => void;
};

const GOLD = "#bd9351";
function outline() {
  const s = new THREE.Shape();
  s.moveTo(-1.69, 1.39);
  s.lineTo(-1.69, -3.05);
  s.bezierCurveTo(-1.69, -3.82, -1.12, -4.13, -0.48, -4.02);
  s.bezierCurveTo(0.32, -3.95, 1.1, -3.19, 1.06, -2.35);
  s.bezierCurveTo(1.03, -1.66, 0.64, -1.29, 0.81, -0.68);
  s.bezierCurveTo(0.95, -0.12, 1.69, 0.32, 1.69, 0.89);
  s.lineTo(1.69, 1.39);
  s.closePath();
  return s;
}
function plate(shape: THREE.Shape, depth = 0.035, bevel = 0.008) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 32,
  });
  g.rotateX(Math.PI / 2);
  return g;
}
function Beam({
  from,
  to,
  radius = 0.025,
  color = GOLD,
}: {
  from: [number, number, number];
  to: [number, number, number];
  radius?: number;
  color?: string;
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from),
      b = new THREE.Vector3(...to),
      direction = b.clone().sub(a);
    return {
      position: a.add(b).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize(),
      ),
      length: direction.length(),
    };
  }, [from, to]);
  return (
    <mesh position={position} quaternion={quaternion} castShadow>
      <cylinderGeometry args={[radius, radius, length, 10]} />
      <meshStandardMaterial color={color} metalness={0.85} roughness={0.26} />
    </mesh>
  );
}
function Branding() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 256;
    const c = canvas.getContext("2d")!;
    c.clearRect(0, 0, 1536, 256);
    c.textAlign = "center";
    c.fillStyle = "#d6b775";
    c.font = "52px Georgia, serif";
    c.fillText("VP", 768, 76);
    c.strokeStyle = "#d6b775";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(620, 55);
    c.lineTo(704, 55);
    c.moveTo(832, 55);
    c.lineTo(916, 55);
    c.stroke();
    c.font = "72px Georgia, serif";
    c.textAlign = "left";
    const name = "VIBE PIANO",
      tracking = 8;
    const width = c.measureText(name).width + (name.length - 1) * tracking;
    let x = (canvas.width - width) / 2;
    for (const letter of name) {
      c.fillText(letter, x, 170);
      x += c.measureText(letter).width + tracking;
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[0, 1.918, 1.432]}>
      <planeGeometry args={[1.25, 0.208]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
export function GrandBody() {
  const geometries = useMemo(() => {
    const outer = outline();
    const rim = outline();
    const inner = outer.getPoints(90).map((p) => new THREE.Vector2(p.x * 0.956, (p.y + 1.15) * 0.967 - 1.15));
    rim.holes.push(new THREE.Path(inner));
    const lid = plate(outline(), 0.055);
    lid.translate(1.69, 0, 0);
    const iron = new THREE.Shape(
      outer.getPoints(90).map((p) => new THREE.Vector2(p.x * 0.925, (p.y + 1.15) * 0.95 - 1.15)),
    );
    for (const [x, z, rx, rz] of [
      [-1.02, -1.5, 0.34, 1.42],
      [-0.3, -1.35, 0.27, 1.3],
      [0.3, -0.8, 0.25, 0.85],
      [0.99, 0.35, 0.24, 0.34],
    ]) {
      const hole = new THREE.Path();
      hole.absellipse(x, z, rx, rz, 0, Math.PI * 2, true, 0);
      iron.holes.push(hole);
    }
    const lidEdge = new THREE.BufferGeometry().setFromPoints(
      outer.getPoints(100).map((p) => new THREE.Vector3(p.x + 1.69, 0.008, p.y)),
    );
    return {
      rim: plate(rim, 0.34, 0.012),
      board: plate(outer, 0.04),
      bottom: plate(outer, 0.1),
      lid,
      iron: plate(iron, 0.018, 0.002),
      lidEdge,
    };
  }, []);
  const strings = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    for (let i = 0; i < 88; i++) {
      const x = -1.46 + (i / 87) * 2.92;
      const tailZ = -3.5 + Math.pow(i / 87, 0.76) * 3.65;
      const tint = new THREE.Color(i < 28 ? "#b57b47" : "#e6d6a5");
      for (let j = 0; j < (i < 24 ? 1 : 2); j++) {
        const dx = j * 0.009;
        positions.push(x + dx, 1.706, 1.08, x * 0.62 - 0.25 + dx, 1.706, tailZ);
        colors.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  }, []);
  useEffect(
    () => () => {
      Object.values(geometries).forEach((g) => g.dispose());
      strings.dispose();
    },
    [geometries, strings],
  );
  const lacquer = (
    <meshPhysicalMaterial
      color="#08090d"
      metalness={0.22}
      roughness={0.19}
      clearcoat={1}
      clearcoatRoughness={0.1}
      envMapIntensity={0.6}
    />
  );
  return (
    <group>
      <mesh geometry={geometries.bottom} position={[0, 1.3, 0]} castShadow>
        {lacquer}
      </mesh>
      <mesh geometry={geometries.board} position={[0, 1.565, 0]} receiveShadow>
        <meshStandardMaterial color="#99734a" roughness={0.5} />
      </mesh>
      <mesh geometry={geometries.rim} position={[0, 1.67, 0]} castShadow receiveShadow>
        {lacquer}
      </mesh>
      <mesh position={[0, 1.52, 1.73]} castShadow>
        <boxGeometry args={[3.47, 0.21, 0.91]} />
        {lacquer}
      </mesh>
      <mesh position={[0, 1.803, 1.34]} castShadow>
        <boxGeometry args={[3.16, 0.31, 0.17]} />
        {lacquer}
      </mesh>
      <Branding />
      <mesh position={[0, 1.69, 1.405]}>
        <boxGeometry args={[3.04, 0.026, 0.045]} />
        <meshStandardMaterial color="#731e28" roughness={1} />
      </mesh>
      {[-1.63, 1.63].map((x) => (
        <mesh key={x} position={[x, 1.66, 1.77]} castShadow>
          <boxGeometry args={[0.16, 0.15, 0.83]} />
          {lacquer}
        </mesh>
      ))}
      <mesh position={[0, 1.576, 2.19]}>
        <boxGeometry args={[3.49, 0.038, 0.018]} />
        <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh geometry={geometries.iron} position={[0, 1.68, 0]} receiveShadow>
        <meshStandardMaterial color="#a77d34" roughness={0.32} metalness={0.65} envMapIntensity={0.55} />
      </mesh>
      <lineSegments geometry={strings}>
        <lineBasicMaterial vertexColors transparent opacity={0.85} />
      </lineSegments>
      <Beam from={[-1.48, 1.67, 1.0]} to={[-0.9, 1.67, -3.42]} radius={0.052} />
      <Beam from={[-0.52, 1.67, 1.0]} to={[-0.27, 1.67, -3.05]} radius={0.038} />
      <Beam from={[-1.4, 1.67, -0.3]} to={[0.92, 1.67, -1.7]} radius={0.042} />
      <Beam from={[-1.35, 1.67, 0.4]} to={[1.37, 1.67, 0.15]} radius={0.037} />
      <Beam from={[-1.42, 1.67, -2.5]} to={[0.78, 1.67, -2.4]} radius={0.03} />
      <group position={[-1.69, 1.8, -0.645]} scale={[1, 1, 0.84]} rotation={[0, 0, 0.48]}>
        <mesh geometry={geometries.lid} castShadow>
          {lacquer}
        </mesh>
        <lineLoop geometry={geometries.lidEdge}>
          <lineBasicMaterial color="#4b4f5a" transparent opacity={0.55} />
        </lineLoop>
        <mesh geometry={geometries.lid} position={[0, -0.071, 0]} scale={[0.985, 0.2, 0.987]}>
          <meshPhysicalMaterial
            color="#100d0a"
            roughness={0.28}
            metalness={0.02}
            clearcoat={0.5}
            envMapIntensity={0.32}
          />
        </mesh>
      </group>
      <Beam from={[0.98, 1.7, -0.8]} to={[0.92, 3.13, -0.8]} radius={0.022} color="#151316" />
      {(
        [
          [-1.43, 1.35],
          [1.43, 1.35],
          [-0.53, -3.25],
        ] as const
      ).map(([x, z]) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position={[0, 0.73, 0]} castShadow>
            <cylinderGeometry args={[0.115, 0.07, 1.23, 12]} />
            {lacquer}
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <sphereGeometry args={[0.09, 16, 10]} />
            <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.075, 0.018]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.066, 0.066, 0.13, 16]} />
            <meshStandardMaterial color="#282420" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <Beam from={[-0.21, 1.28, 1.38]} to={[-0.14, 0.25, 1.58]} radius={0.023} color="#0c0d10" />
      <Beam from={[0.21, 1.28, 1.38]} to={[0.14, 0.25, 1.58]} radius={0.023} color="#0c0d10" />
      <mesh position={[0, 0.4, 1.57]}>
        <boxGeometry args={[0.37, 0.36, 0.08]} />
        {lacquer}
      </mesh>
      {[-0.12, 0, 0.12].map((x) => (
        <mesh key={x} position={[x, 0.21, 1.74]} rotation={[-0.12, 0, 0]}>
          <boxGeometry args={[0.075, 0.032, 0.27]} />
          <meshStandardMaterial color="#d3af67" metalness={1} roughness={0.17} />
        </mesh>
      ))}
      <group position={[0, 0, 3.12]}>
        <mesh position={[0, 0.84, 0]} castShadow>
          <boxGeometry args={[1.39, 0.16, 0.62]} />
          <meshPhysicalMaterial color="#151418" roughness={0.47} clearcoat={0.2} />
        </mesh>
        {[-0.57, 0.57].flatMap((x) =>
          [-0.22, 0.22].map((z) => (
            <mesh key={`${x}:${z}`} position={[x, 0.42, z]} castShadow>
              <boxGeometry args={[0.075, 0.76, 0.075]} />
              {lacquer}
            </mesh>
          )),
        )}
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} position={[-0.56 + i * 0.125, 0.927, 0]}>
            <sphereGeometry args={[0.012, 6, 6]} />
            <meshStandardMaterial color="#29262b" roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
function PianoKey({
  pianoKey,
  geometry,
  active,
  hint,
  onPress,
  onRelease,
}: {
  pianoKey: (typeof PIANO_KEYS)[number];
  geometry: THREE.BufferGeometry;
  active: boolean;
  hint: boolean;
} & Pick<SceneProps, "onPress" | "onRelease">) {
  const ref = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>>(null);
  const hover = useRef(false);
  useFrame((_, dt) => {
    if (ref.current)
      ref.current.rotation.x = THREE.MathUtils.damp(ref.current.rotation.x, active ? 0.057 : 0, 28, dt);
    if (mesh.current) {
      const mat = mesh.current.material;
      mat.emissive.copy(active ? PRESSED : hint ? HINT : IDLE);
      mat.emissiveIntensity = THREE.MathUtils.damp(
        mat.emissiveIntensity,
        active ? 1.5 : hint ? 1.2 : hover.current ? 0.15 : 0,
        18,
        dt,
      );
    }
  });
  const press = (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    onPress?.(pianoKey.midi, `pointer:${event.pointerId}`);
  };

  return (
    <group ref={ref} position={[pianoKey.x, KEY_TOP_Y + (pianoKey.white ? 0 : 0.047), KEY_BACK_Z]}>
      <mesh
        ref={mesh}
        geometry={geometry}
        castShadow
        receiveShadow
        onPointerDown={press}
        onPointerUp={(event) => onRelease?.(`pointer:${event.pointerId}`)}
        onPointerOver={() => {
          hover.current = true;
        }}
        onPointerOut={() => {
          hover.current = false;
        }}
        userData={{ midi: pianoKey.midi, xrKey: true }}
      >
        <meshPhysicalMaterial
          color={active ? "#d09606" : hint ? "#068873" : pianoKey.white ? "#e1dccd" : "#0d0e12"}
          roughness={pianoKey.white ? 0.22 : 0.16}
          metalness={pianoKey.white ? 0.02 : 0.12}
          clearcoat={0.9}
          clearcoatRoughness={0.13}
          emissive="#000000"
        />
      </mesh>
    </group>
  );
}
export function Keyboard({
  activeMidis,
  hintMidis,
  onPress,
  onRelease,
}: Pick<SceneProps, "activeMidis" | "hintMidis" | "onPress" | "onRelease">) {
  const geometries = useMemo(() => {
    const make = (w: number, l: number, h: number, bevel: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0);
      s.lineTo(w / 2, 0);
      s.lineTo(w / 2, l);
      s.lineTo(-w / 2, l);
      s.closePath();
      return plate(s, h, bevel);
    };
    // Extrusion bevels extend past the outline: leave a visible gap after both edges.
    return {
      white: make(WHITE_WIDTH, WHITE_LENGTH, 0.044, 0.0005),
      black: make(BLACK_WIDTH, BLACK_LENGTH, 0.063, 0.0015),
    };
  }, []);
  useEffect(
    () => () => {
      geometries.white.dispose();
      geometries.black.dispose();
    },
    [geometries],
  );
  return (
    <group>
      {PIANO_KEYS.map((key) => (
        <PianoKey
          key={key.midi}
          pianoKey={key}
          active={activeMidis.includes(key.midi)}
          hint={!!hintMidis?.includes(key.midi)}
          onPress={onPress}
          onRelease={onRelease}
          geometry={key.white ? geometries.white : geometries.black}
        />
      ))}
    </group>
  );
}
