import { useRef } from "react";
import * as T from "three";
import { batch, useMotion, useShape, type Parts } from "./exhibitGeometry";

const teams = [
  { side: -1, light: "#57ffff", crystal: "#16acff", robe: "#3261df" },
  { side: 1, light: "#ffab49", crystal: "#ff4b21", robe: "#bc153c" },
];
const brass = "#ffca62";
const stone = "#47556d";
const disk = (r: number, h: number, y: number) => new T.CylinderGeometry(r, r, h, 12).translate(0, y, 0);
const ring = (r: number, y: number, thickness = 0.012) =>
  new T.TorusGeometry(r, thickness, 5, 24).rotateX(Math.PI / 2).translate(0, y, 0);

function board() {
  const parts: Parts = [
    [new T.CylinderGeometry(1.0, 0.8, 0.26, 12).translate(0, -0.216, 0), "#223657"],
    [disk(0.843, 0.034, -0.34), brass],
    [disk(1.005, 0.055, -0.095), "#5173a3"],
    [disk(0.996, 0.018, -0.055), brass],
    [disk(0.98, 0.05, -0.024), "#137348"],
  ];
  for (const [part] of parts) part.scale(1.67, 1, 1.34);

  // The river sits below three rounded stone paths running to each sanctuary.
  const river = new T.CatmullRomCurve3(
    [-1.25, -0.85, -0.49, 0, 0.49, 0.85, 1.25].map((z) => new T.Vector3(0.09 * Math.sin(z * 4), 0, z))
  );
  parts.push([new T.TubeGeometry(river, 24, 0.12, 8).scale(1, 0.07, 1).translate(0, 0.005, 0), "#26c8fa"]);
  for (const s of [-1, 0, 1]) {
    const route = new T.CatmullRomCurve3(
      [
        [-1.22, 0],
        [-0.81, 0.68],
        [-0.47, 0.9],
        [0, 1],
        [0.47, 0.9],
        [0.81, 0.68],
        [1.22, 0],
      ].map(([x, z]) => new T.Vector3(x, 0, z * s))
    );
    parts.push([new T.TubeGeometry(route, 28, 0.098, 8).scale(1, 0.15, 1).translate(0, 0.018, 0), "#c5b286"]);
    for (let i = -2; i <= 2; i++) {
      parts.push([new T.BoxGeometry(0.061, 0.035, 0.194).translate(i * 0.065, 0.036, s), "#ae8663"]);
    }
  }

  for (const { side, robe } of teams) {
    for (const z of [-1, 1]) {
      const x = side * 0.82;
      const tower = z * 0.65;
      parts.push(
        [disk(0.179, 0.012, 0.034).translate(x, 0, tower), "#394b53"],
        [disk(0.153, 0.065, 0.052).translate(x, 0, tower), stone],
        [new T.CylinderGeometry(0.075, 0.12, 0.294, 8).translate(x, 0.22, tower), "#e5dbc9"],
        [disk(0.128, 0.07, 0.372).translate(x, 0, tower), stone],
        [disk(0.13, 0.022, 0.406).translate(x, 0, tower), brass]
      );
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        parts.push([
          new T.BoxGeometry(0.065, 0.086, 0.065).translate(
            x + Math.cos(angle) * 0.094,
            0.45,
            tower + Math.sin(angle) * 0.094
          ),
          robe,
        ]);
      }
      for (const [a, b, size] of [
        [0.33, 0.34, 0.26],
        [0.54, 0.28, 0.19],
        [0.48, 0.57, 0.23],
        [0.68, 0.37, 0.31],
        [0.27, 0.64, 0.18],
        [1.2, 0.49, 0.21],
        [1.08, 0.72, 0.15],
      ]) {
        const px = side * a,
          pz = z * b;
        parts.push(
          [disk(size * 0.62, 0.008, 0.006).translate(px, 0, pz), "#0d5444"],
          [new T.ConeGeometry(size * 0.54, size, 6).translate(px, size * 0.55, pz), "#0d5247"],
          [
            new T.ConeGeometry(size * 0.4, size * 0.86, 6).translate(px, size * 0.89, pz),
            size > 0.22 ? "#37ca80" : "#83d55c",
          ]
        );
      }
    }
    const base = 1.22 * side;
    parts.push(
      [disk(0.288, 0.11, 0.08).translate(base, 0, 0), stone],
      [disk(0.235, 0.055, 0.15).translate(base, 0, 0), brass],
      [disk(0.18, 0.09, 0.21).translate(base, 0, 0), robe]
    );
    for (let i = -1; i <= 1; i++) {
      const blade = new T.ConeGeometry(0.076, 0.48, 5).rotateX(i * 0.23);
      parts.push([blade.translate(base + side * 0.16, 0.35, i * 0.166), "#91a7cd"]);
    }
  }
  return batch(parts);
}

function enchantments() {
  const parts: Parts = [];
  for (const { side, light } of teams) {
    for (const z of [-0.65, 0.65]) {
      parts.push(
        [new T.OctahedronGeometry(0.097).scale(1, 1.85, 1).translate(0.82 * side, 0.535, z), light],
        [ring(0.147, 0.104).translate(0.82 * side, 0, z), light]
      );
    }
    const base = 1.22 * side;
    parts.push(
      [ring(0.207, 0.525).translate(base, 0, 0), light],
      [ring(0.238, 0.19, 0.018).translate(base, 0, 0), light],
      [ring(0.3, 0.045).translate(base, 0, 0), light],
      [new T.CylinderGeometry(0.008, 0.025, 0.42, 6).translate(base, 0.431, 0), light]
    );
  }
  return batch(parts);
}

// A hooded mage leads two small units. The whole wave is one draw.
function squad(team: (typeof teams)[number]) {
  const parts: Parts = [];
  for (let i = 0; i < 3; i++) {
    const x = team.side * 0.188 * i;
    const h = i === 0 ? 1 : 0.64;
    const model: Parts = [
      [new T.ConeGeometry(0.11, 0.21, 8).translate(0, 0.129, 0), team.robe],
      [new T.SphereGeometry(0.102, 10, 7).translate(0, 0.237, 0), team.robe],
      [new T.SphereGeometry(0.079, 8, 6).translate(0, 0.231, 0.045), "#11152f"],
      [
        new T.ConeGeometry(0.112, 0.192, 8).rotateZ(-team.side * 0.32).translate(0.035 * team.side, 0.367, 0),
        team.robe,
      ],
      [ring(0.113, 0.291), brass],
    ];
    for (const s of [-1, 1]) {
      model.push([
        new T.SphereGeometry(0.014, 6, 4).scale(1, 1.6, 1).translate(s * 0.03, 0.24, 0.12),
        "#fff5b4",
      ]);
    }
    for (const [part, color] of model)
      parts.push([
        part
          .rotateY(-team.side * 0.55)
          .scale(h, h, h)
          .translate(x, 0.043, 0),
        color,
      ]);
  }
  return batch(parts);
}

function Team({ team, reduced }: { team: (typeof teams)[number]; reduced: boolean }) {
  const figures = useShape(() => squad(team));
  const wave = useRef<T.Mesh>(null!);
  const crystal = useRef<T.Mesh>(null!);
  const shot = useRef<T.Mesh>(null!);
  const { side } = team;
  useMotion(reduced, (t) => {
    const phase = t * 1.72;
    const flight = (t * 0.63 + (side > 0 ? 0.5 : 0)) % 1;
    wave.current.position.x = side * (0.4 + 0.127 * Math.sin(phase));
    wave.current.position.y = 0.018 * Math.abs(Math.sin(phase * 4));
    crystal.current.rotation.y = t * side * 1.4;
    crystal.current.position.y = 0.663 + 0.043 * Math.sin(phase + side);
    shot.current.position.set(side * (0.4 - 0.8 * flight), 0.29 + 0.37 * Math.sin(Math.PI * flight), 0);
    shot.current.scale.setScalar(Math.sin(Math.PI * flight));
  });
  return (
    <>
      <mesh ref={crystal} position={[1.22 * side, 0.663, 0]} scale={[1, 1.52, 1]}>
        <octahedronGeometry args={[0.204]} />
        <meshStandardMaterial
          color={team.light}
          emissive={team.crystal}
          emissiveIntensity={0.67}
          roughness={0.22}
          metalness={0.39}
          flatShading
        />
      </mesh>
      <mesh ref={wave} geometry={figures} position-x={0.4 * side}>
        <meshStandardMaterial vertexColors roughness={0.62} />
      </mesh>
      <mesh ref={shot} position={[side * 0.15, 0.54, 0]}>
        <sphereGeometry args={[0.047, 8, 6]} />
        <meshBasicMaterial color={team.light} toneMapped={false} />
      </mesh>
    </>
  );
}

export function OmobaArena({ reduced }: { reduced: boolean }) {
  const platform = useShape(board);
  const lights = useShape(enchantments);
  const arena = useRef<T.Group>(null!);
  useMotion(reduced, (t) => {
    arena.current.rotation.y = -0.23 + 0.22 * Math.sin(t * 0.57);
    arena.current.position.y = 1.69 + 0.044 * Math.sin(t * 1.8);
  });
  return (
    <group ref={arena} position-y={1.69} rotation-y={-0.23}>
      <group rotation-x={0.7} rotation-z={-0.145}>
        <mesh geometry={platform}>
          <meshStandardMaterial vertexColors roughness={0.75} metalness={0.08} flatShading />
        </mesh>
        <mesh geometry={lights}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        {teams.map((team) => (
          <Team key={team.side} team={team} reduced={reduced} />
        ))}
      </group>
    </group>
  );
}
