import { Paint, mix, tau, type Point } from "./paint";
import { patches } from "./session";
import { edge, ground, randomStream, shore, trail } from "./valley";

export type Tree = { x: number; y: number; z: number; size: number; angle: number; species: number };

export function woodland() {
  const random = randomStream(1205);
  const trees: Tree[] = [];
  function tree(x: number, z: number, size: number, species: number) {
    trees.push({ x, y: ground(x, z) - 0.17, z, size, species, angle: random() * tau });
  }
  // Keep a window between the old orchard trees for both camera heights.
  tree(-8, 27, 1.09, 0);
  tree(9, 30, 0.94, 1);
  tree(-8, 5, 1.05, 2);
  tree(12, -7, 1.06, 0);
  tree(-15, 19, 1.2, 1);
  tree(17, 42, 0.83, 2);
  tree(-16, 53, 0.87, 0);
  tree(32, 20, 1.16, 2);
  tree(46, 2, 1.35, 0);
  for (let i = 0; i < 930; i++) {
    const x = (random() - 0.5) * edge * 2,
      z = (random() - 0.5) * edge * 2;
    if (
      shore(x, z) < 1.7 ||
      trail(x, z) < 3.6 ||
      (Math.abs(x) < 6 && z > -16) ||
      (x > 0 && x < 27 && z > 2 && z < 32) ||
      (Math.abs(x) < 15 && z > 33) ||
      patches.some((p) => Math.hypot(p.x - x, p.z - z) < 2.9)
    )
      continue;
    const orchard = random() < 0.19 && Math.hypot(x, z) < 61;
    if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (orchard || t.species < 3 ? 64 : 15))) continue;
    tree(x, z, 0.68 + 0.67 * random(), orchard ? Math.floor(random() * 3) : 3 + Math.floor(random() * 3));
  }
  return trees;
}

const orchardColors = [
  [0x144458, 0x148075, 0x60bc74, 0xc1e666],
  [0x30445e, 0x3c8574, 0xa0cb53, 0xffdf70],
  [0x702764, 0xc74574, 0xff7785, 0xffc190],
];

export function orchardTree(species: number) {
  const random = randomStream(species * 34 + 317);
  const b = new Paint();
  const [shade, mid, top, light] = orchardColors[species];
  const bark = 0x613549;
  b.shape(
    [
      [0, -0.6, 0, 1.62, 0x332942],
      [0, 1, 0, 1, 0x4d3241],
      [0.35, 3, 0, 0.76, bark],
      [0.16, 5, 0.2, 0.83, bark],
      [-0.85, 7, 0.25, 0.64, 0x804550],
      [0, 10, 0.35, 0.32, bark],
    ],
    10,
    { rough: 0.21, light: 0.32 },
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7,
      x = Math.cos(a),
      z = Math.sin(a);
    b.pole([x * 0.43, 1.8, z * 0.45], [x * 2.6, -0.24, z * 2.6], 0.55, 0.13, 0x583343);
  }

  function tuft(x: number, y: number, z: number, r: number) {
    b.blob(x, y, z, r, r * 0.71, r * 0.93, shade, top, 8, 0.23, 0.46);
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5,
        h = random() * 0.66 - 0.22;
      b.blob(
        x + Math.sin(a) * r * 0.69,
        y + h * r,
        z + Math.cos(a) * r * 0.68,
        r * 0.61,
        r * 0.5,
        r * 0.63,
        h > 0 ? mid : shade,
        h > 0.16 ? light : top,
        6,
        0.23,
        0.65,
      );
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5,
      x = Math.cos(a),
      z = Math.sin(a);
    const reach = 3.3 + random() * 1.2;
    const knee: Point = [x * 2.45, 5.3 + i * 0.67, z * 2.6];
    const end: Point = [x * reach, 7.25 + i * 0.67, z * reach];
    b.pole([0.2, 3.45 + i * 0.66, 0], knee, 0.57, 0.32, bark);
    b.pole(knee, end, 0.34, 0.17, bark);
    b.pole(knee, [end[0] - 1, end[1] + 0.3, end[2] + 0.9], 0.23, 0.09, bark, 5);
    tuft(...end, 2.6 + random() * 0.7);
    // Strands of flowering vines and little pendant seed lights.
    for (let j = 0; j < 6; j++) {
      const x0 = end[0] + Math.cos(j) * 2.1,
        z0 = end[2] + Math.sin(j) * 2.1;
      const length = 1.2 + random() * 3.4;
      b.pole([x0, end[1], z0], [x0 - 0.18, end[1] - length, z0], 0.046, 0.026, 0x34504b, 3);
      for (let k = 1; k <= 6; k++) {
        const h = end[1] - (length * k) / 6;
        const u = x0 - (0.18 * k) / 6;
        const p = b.dot(u, h, z0, shade);
        b.dot(u + (k % 2 ? 0.29 : -0.27), h - 0.17, z0 + 0.08, mid, 0.84);
        b.dot(u + 0.02, h - 0.47, z0 + 0.12, top, 0.79);
        b.indices.push(p, p + 1, p + 2);
      }
      if (j % 3 === 1) b.blob(x0 - 0.18, end[1] - length, z0, 0.13, 0.23, 0.13, 0xff7c39, 0xfffb9c, 5, 0.03);
    }
  }
  tuft(0, 11, 0, 4);
  return b.geometry();
}

const firColors = [
  [0x102c47, 0x176163, 0x68b775],
  [0x132546, 0x235671, 0x39a896],
  [0x203154, 0x246c70, 0xabd659],
];
export function pine(species: number) {
  const b = new Paint();
  const [base, mid, tip] = firColors[species - 3];
  b.pole([0, -0.78, 0], [0, 6, 0], 0.46, 0.19, 0x452944);
  for (let i = 0; i < 4; i++) {
    const r = 2.89 - i * 0.47,
      y = 2.4 + i * 2.3,
      c = mix(base, mid, i * 0.21);
    b.shape(
      [
        [0, y + 0.4, 0, 0.18, c],
        [0, y, 0, r, c],
        [0.14, y + 1.35, 0, 0.65 * r, mix(mid, tip, 0.12 * i)],
        [0, y + 4.72, 0, 0, tip],
      ],
      8,
      { rough: 0.27, phase: i * 1.71, wind: 0.5 },
    );
  }
  return b.geometry();
}

// Dense bands of firs beyond the playable basin. Low-detail silhouettes
// share one buffer instead of creating thousands of scene nodes.
export function highlands() {
  const b = new Paint(),
    rand = randomStream(888);
  const segments = 160;
  function slope(a: number, r: number) {
    const crest = Math.sin(a * 7 + 1.7 * r) * 0.34 + Math.sin(17 * a + 0.51 * r) * 0.21 + Math.cos(a * 5) * 0.36;
    const notches = Math.sin(41 * a + 0.12 * r) * 0.13 + Math.sin(29 * a) * 0.15;
    return (r === 0 ? 1 : r === 1 ? 15 : r === 2 ? 28 : 43) + (crest + notches) * (r * 7 + 6);
  }
  for (let r = 0; r < 4; r++) {
    const radius = [62, 97, 139, 187][r];
    for (let i = 0; i <= segments; i++) {
      const a = (tau * i) / segments;
      const y = slope(a, r);
      const n = b.dot(radius * Math.sin(a), y, radius * Math.cos(a), [0x15364c, 0x19575a, 0x365d78, 0x786e95][r]);
      if (i && r) b.quad(n - 1, n, n - segments - 1, n - segments - 2);
    }
  }
  for (let i = 0; i < 2650; i++) {
    const a = rand() * tau,
      r = 74 + rand() * 72,
      t = Math.min(1, (r - 62) / 35);
    const y =
      (r < 97 ? mixHeight(slope(a, 0), slope(a, 1), t) : mixHeight(slope(a, 1), slope(a, 2), (r - 97) / 42)) - 3;
    const x = r * Math.sin(a),
      z = r * Math.cos(a),
      h = 6 + rand() * 12;
    if (Math.max(Math.abs(x), Math.abs(z)) < 70) continue;
    const c = mix(0x0b3549, 0x267765, rand());
    for (let j = 0; j < 2; j++) {
      const width = h * (0.26 - j * 0.08);
      const n = b.dot(x, y + h * (0.7 + j * 0.3), z, mix(c, 0x76bd83, 0.34));
      for (let k = 0; k < 5; k++) {
        const angle = (tau * k) / 5;
        b.dot(x + Math.cos(angle) * width, y + h * j * 0.35, z + Math.sin(angle) * width, c);
        b.indices.push(n, n + 1 + k, n + 1 + ((k + 1) % 5));
      }
    }
  }
  return b.geometry();
}
function mixHeight(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
