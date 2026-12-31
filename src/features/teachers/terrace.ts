import * as T from "three";
import { Kit, halo, seed, canvasMap, type XYZ } from "../academy/kit";

const stone = "#585551",
  basalt = "#302f2e",
  brass = "#a58455",
  flat: XYZ = [-Math.PI / 2, 0, 0];
export const dais: XYZ = [0, 0, -2.8];
export const columns = [-1, 1].flatMap((side) =>
  [0.65, 0.96, 1.27, 1.58, 1.89, 2.2, 2.51].map(
    (a) => [side * Math.sin(a) * 11.77, -Math.cos(a) * 11.77] as const,
  ),
);

// Bake long raking shadows, slab joints and contact darkening into a single
// surface. The multiplayer canvas doesn't need a real-time shadow pass.
function paving() {
  const map = canvasMap(1536, 1536),
    c = map.image.getContext("2d")!,
    rng = seed(301);
  c.translate(768, 768);
  c.scale(1536 / 27, 1536 / 27);
  c.fillStyle = "#494949";
  c.fillRect(-14, -14, 28, 28);
  for (let i = -6; i < 6; i++)
    for (let j = -10; j < 10; j++) {
      const l = Math.round(111 + 11 * rng());
      c.fillStyle = "rgb(" + l + "," + (l - 2) + "," + (l - 6) + ")";
      c.fillRect(2.4 * i + (j % 2) * 1.2 + 0.008, 1.5 * j + 0.008, 2.384, 1.484);
    }
  const pixels = c.getImageData(0, 0, 1536, 1536);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const f = (rng() - 0.5) * 14;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += f;
  }
  c.putImageData(pixels, 0, 0);
  const shade = (x: number, z: number, r: number, m: string, edge: string) => {
    const g = c.createRadialGradient(x, z, 0, x, z, r);
    g.addColorStop(0, m);
    g.addColorStop(1, edge);
    c.fillStyle = g;
    c.fillRect(x - r, z - r, 2 * r, 2 * r);
  };
  shade(3, -7, 15, "#ffddacb0", "#ffd38e00");
  for (const [x, z] of [...columns, [0, dais[2]]]) {
    const w = x === 0 ? 1.26 : 0.61;
    c.save();
    c.translate(x, z);
    c.rotate(0.406);
    const g = c.createLinearGradient(0, 0, 0, 16);
    g.addColorStop(0, "#101a23a3");
    g.addColorStop(1, "#10151f00");
    c.fillStyle = g;
    c.fillRect(-w, 0, w * 2, 16);
    c.restore();
    shade(x, z, 4 * w, "#0e1114ef", "#151a2000");
  }
  shade(0, 0, 14, "#19202800", "#0d131b72");
  shade(0, dais[2], 4.6, "#010509fa", "#01050900");
  const ground = new T.Mesh(
    new T.CircleGeometry(13.5, 120),
    new T.MeshStandardMaterial({ map, roughness: 0.65 }),
  );
  ground.rotation.x = -Math.PI / 2;
  return ground;
}

function pedestal(k: Kit) {
  const [, , z] = dais;
  for (const [r, y, h, col] of [
    [3.06, 0.044, 0.088, stone],
    [2.65, 0.15, 0.13, basalt],
    [2.58, 0.22, 0.025, brass],
    [2.49, 0.282, 0.1, "#48443f"],
  ] as const)
    k.cyl([0, y, z], r, h, col, r, 96);
  for (const [w, d, y, h, col] of [
    [2.28, 1.96, 0.415, 0.16, basalt],
    [2.02, 1.75, 1.073, 1.17, "#373532"],
    [2.05, 1.76, 1.666, 0.018, brass],
    [2.13, 1.85, 1.74, 0.126, basalt],
  ] as const)
    k.box([0, y, z], [w, h, d], col);
  const map = canvasMap(1024, 176),
    c = map.image.getContext("2d")!;
  c.font = "76px Georgia, serif";
  c.fillStyle = "#efdab0";
  c.textAlign = "center";
  c.fillText("Σ Ω Κ Ρ Α Τ Η Σ", 512, 117);
  const letters = new T.Mesh(
    new T.PlaneGeometry(1.96, 0.34),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  letters.position.set(0, 1.08, z + 0.879);
  k.group.add(letters);
  for (const side of [-1, 1]) {
    k.box([side * 1.65, 0.349, z + 0.56], [0.033, 0.019, 1.64], "#ffd397", undefined, 2);
    halo(k.group, [side * 1.65, 0.365, z + 0.52], 1, 2.88, "#fcad58", 0.33, true);
  }
}

export function terrace() {
  const k = new Kit();
  k.group.add(paving());
  k.cyl([0, -0.52, 0], 13.49, 1, basalt, 13.43, 120);
  k.cyl([0, -2, 0], 13.39, 2, stone, 13, 120);
  for (const r of [3.39, 3.46, 7.54, 10.36, 13.12])
    k.ring([0, 0.007, r < 4 ? dais[2] : 0], r, 0.012, brass, flat);
  pedestal(k);
  for (const [i, [x, z]] of columns.entries()) {
    const h = 7.65;
    k.cyl([x, h / 2, z], 0.508, h, "#494641", 0.63, 32);
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16,
        s = Math.sin(a),
        c = Math.cos(a);
      k.bar(
        [x + s * 0.623, 0.31, z + c * 0.623],
        [x + s * 0.502, h - 0.31, z + c * 0.502],
        0.047,
        "#67635b",
        0.06,
        5,
      );
    }
    for (const y of [0.13, h - 0.13]) k.cyl([x, y, z], 0.766, 0.26, stone, 0.766, 40);
    for (const y of [0.28, h - 0.28]) k.cyl([x, y, z], 0.667, 0.05, brass, 0.667, 40, 1);
    if (i % 7 !== 6) {
      const [a, b] = columns[i + 1];
      for (const [dy, height, w, col] of [
        [0.27, 0.54, 1.57, stone],
        [0.56, 0.04, 1.61, brass],
        [0.73, 0.3, 1.72, basalt],
      ] as const)
        k.box([(x + a) / 2, h + dy, (z + b) / 2], [3.91, height, w], col, [0, -Math.atan2(b - z, a - x), 0]);
    }
    if (i % 7 === 0 || i % 7 === 6) k.box([x, h + 0.35, z], [1.6, 0.7, 1.6], basalt);
    const lx = x * 0.926,
      lz = z * 0.926;
    k.cyl([lx, 0.033, lz], 0.126, 0.04, "#ffce94", 0.126, 22, 2);
    halo(k.group, [lx, 0.14, lz], 1.53, 1.25, "#ffaf60", 0.34);
  }
  return k.finish();
}
