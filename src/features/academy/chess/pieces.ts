import * as T from "three";
import { Kit } from "../kit";
import type { Color, PieceSymbol } from "chess.js";

const heights = { k: 1.26, q: 1.15, b: 1.02, n: 0.95, r: 0.85, p: 0.71 };
const names = { k: "King", q: "Queen", b: "Bishop", n: "Knight", r: "Rook", p: "Pawn" };
const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

// Model units are squares. Each side shares one prototype for each turned body.
export function carve(type: PieceSymbol, side: Color) {
  const k = new Kit(),
    ivory = side === "w";
  const main = ivory ? "#fdf1d9" : "#28251f",
    edge = ivory ? "#e7d0ac" : "#403931",
    inset = ivory ? "#815137" : "#171615";
  const metal = ivory ? "#c07c2b" : "#e9b360";
  const lathe = (points: number[][], color = main) => {
    const shape = points.map(([r, y]) => new T.Vector2(r, y));
    k.add(new T.LatheGeometry(shape, 24), color, [0, 0, 0], undefined, 1);
  };
  const band = (y: number, r: number, w = 0.013, color = metal) => k.ring([0, y, 0], r, w, color, flat);
  const ball = (y: number, r: number, sy = r, color = main) => k.ball([0, y, 0], [r, sy, r], color, 2, 1);
  const radius = type === "p" ? 0.273 : type === "k" || type === "q" ? 0.37 : 0.331;
  // Stepped foot, metal fillet, ogee and long concave waist.
  lathe(
    [
      [0, 0],
      [0.35, 0],
      [0.37, 0.024],
      [0.37, 0.065],
      [0.357, 0.085],
      [0.316, 0.11],
      [0.31, 0.142],
      [0.29, 0.17],
      [0.24, 0.193],
      [0, 0.195],
    ].map(([r, y]) => [(r * radius) / 0.37, y]),
    edge,
  );
  band(0.075, radius * 0.98);
  band(0.145, radius * 0.83, 0.009, inset);
  if (type === "n") {
    const profile = new T.Shape();
    const points = [
      [0.265, 0.17],
      [0.247, 0.38],
      [0.17, 0.65],
      [0.067, 0.81],
      [0.061, 0.96],
      [-0.04, 0.865],
      [-0.117, 0.85],
      [-0.174, 0.743],
      [-0.35, 0.603],
      [-0.323, 0.48],
      [-0.244, 0.469],
      [-0.13, 0.53],
      [-0.066, 0.51],
      [-0.118, 0.369],
      [-0.236, 0.235],
      [-0.23, 0.17],
    ];
    points.forEach(([x, y], i) => (i ? profile.lineTo(x, y) : profile.moveTo(x, y)));
    profile.closePath();
    const horse = new T.ExtrudeGeometry(profile, {
      depth: 0.2,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.034,
      bevelThickness: 0.062,
    }).translate(0, 0, -0.1);
    k.add(horse, main, [0, 0, 0]);
    for (let i = 0; i < 5; i++) {
      k.box([0.17 + i * 0.035, 0.748 - i * 0.092, 0], [0.115, 0.115, 0.237], inset, [0, 0, 0.26]);
    }
    for (const dir of [-1, 1]) {
      k.ball([-0.088, 0.733, 0.16 * dir], [0.038, 0.036, 0.014], metal, 1, 1);
      k.ball([-0.088, 0.733, 0.172 * dir], [0.019, 0.02, 0.008], inset);
      k.bar([-0.245, 0.57, dir * 0.157], [-0.129, 0.698, dir * 0.157], 0.012, metal);
      k.bar([-0.245, 0.57, dir * 0.157], [-0.027, 0.417, dir * 0.16], 0.013, metal);
    }
    band(0.185, 0.24);
    k.cyl([0, 0.2, 0], 0.25, 0.04, main, 0.275, 24, 1);
  } else if (type === "r") {
    lathe([
      [0.24, 0.18],
      [0.24, 0.22],
      [0.198, 0.248],
      [0.19, 0.47],
      [0.221, 0.53],
      [0.3, 0.58],
      [0.3, 0.67],
      [0.163, 0.67],
      [0.163, 0.626],
      [0, 0.626],
    ]);
    band(0.54, 0.24);
    band(0.652, 0.3, 0.012);
    k.cyl([0, 0.676, 0], 0.171, 0.012, inset);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      k.box([Math.sin(a) * 0.23, 0.733, Math.cos(a) * 0.23], [0.153, 0.14, 0.132], edge, [0, a, 0], 1);
    }
  } else {
    const h = type === "p" ? 0.39 : type === "b" ? 0.573 : 0.668;
    const w = type === "p" ? 0.78 : type === "b" ? 0.9 : 1;
    lathe(
      [
        [0.25, 0.176],
        [0.243, 0.21],
        [0.21, 0.231],
        [0.17, 0.27],
        [0.135, 0.24 + (h - 0.24) * 0.51],
        [0.132, h - 0.067],
        [0.205, h - 0.026],
        [0.241, h],
        [0.231, h + 0.033],
        [0.133, h + 0.05],
        [0, h + 0.05],
      ].map(([r, y]) => [r * w, y]),
    );
    band(h + 0.005, 0.239 * w, 0.014);
    if (type === "p") ball(0.554, 0.173);
    if (type === "b") {
      lathe([
        [0.098, 0.593],
        [0.175, 0.647],
        [0.202, 0.72],
        [0.181, 0.791],
        [0.131, 0.857],
        [0.032, 0.959],
        [0, 0.959],
      ]);
      // Inlaid diagonal mitre cut on both faces.
      for (const z of [-1, 1])
        k.bar([-0.126, 0.646, z * 0.128], [0.078, 0.882, z * 0.093], 0.025, inset, 0.022, 6);
      ball(0.97, 0.062, 0.063, metal);
    }
    if (type === "q") {
      lathe(
        [
          [0.13, 0.69],
          [0.177, 0.762],
          [0.248, 0.886],
          [0.259, 0.932],
          [0.233, 0.955],
          [0.116, 0.87],
          [0, 0.881],
        ],
        edge,
      );
      band(0.876, 0.236, 0.017);
      ball(0.935, 0.149, 0.108);
      ball(1.088, 0.061, 0.079, metal);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          x = Math.sin(a),
          z = Math.cos(a);
        k.bar([x * 0.219, 0.87, z * 0.219], [x * 0.276, 1.026, z * 0.276], 0.022, metal, 0.052, 6, 1);
        k.ball([x * 0.276, 1.034, z * 0.276], [0.044, 0.05, 0.044], metal, 1, 1);
      }
    }
    if (type === "k") {
      lathe([
        [0.13, 0.69],
        [0.209, 0.756],
        [0.255, 0.839],
        [0.245, 0.884],
        [0.16, 0.923],
        [0.085, 0.942],
        [0, 0.942],
      ]);
      band(0.87, 0.251, 0.018);
      ball(0.935, 0.088, 0.062, metal);
      k.box([0, 1.1, 0], [0.089, 0.332, 0.076], main);
      k.box([0, 1.159, 0], [0.277, 0.081, 0.076], main);
      for (const s of [-1, 1]) {
        k.box([0, 1.102, s * 0.042], [0.037, 0.29, 0.012], metal, undefined, 1);
        k.box([0, 1.156, s * 0.042], [0.239, 0.034, 0.012], metal, undefined, 1);
      }
    }
  }
  const item = k.finish();
  item.name = (ivory ? "White " : "Black ") + names[type];
  item.userData.height = heights[type];
  item.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.material.metalness = 0.15;
      o.material.roughness = 0.28;
      o.material.flatShading = false;
      o.receiveShadow = false;
    }
  });
  if (!ivory && type === "n") item.rotation.y = Math.PI;
  return item;
}

export function prototypes() {
  const pieces = new T.Group();
  for (const color of ["w", "b"] as const)
    for (const kind of ["k", "q", "r", "b", "n", "p"] as const) {
      const model = carve(kind, color);
      model.userData.code = color + kind;
      pieces.add(model);
    }
  return pieces;
}
