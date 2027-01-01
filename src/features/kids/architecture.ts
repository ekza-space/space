import * as T from "three";
import { Kit, seed, type XYZ } from "../academy/kit";
import { doors, doorIds, type Door } from "./session";
import { paint } from "./labels";

const pi = Math.PI;
const cream = "#fff3c9",
  gold = "#ffc443";
const shadow = "#31775a";
const xz: XYZ = [-pi / 2, 0, 0];
export const face = (door: Door) => {
  const [x, z] = doors[door];
  return Math.atan2(-x, 2.5 - z);
};

// The path network sits just above the meadow. Merge the separate gravel,
// borders and inlaid star into one vertex-coloured mesh.
export function paths() {
  const k = new Kit();
  const random = seed(77);
  const layers = ["#c18645", "#f2bb64", "#ffe4a0"];
  const disc = (x: number, z: number, r: number, h: number, c: string, n = 48) =>
    k.add(new T.CircleGeometry(r, n), c, [x, h, z], xz, 2);
  for (const [index, color] of layers.entries()) {
    const pad = (2 - index) * 0.092;
    const h = 0.018 + index * 0.007;
    disc(0, 0, 3.54 + pad, h, color);
    for (const [i, id] of [...doorIds, "spawn" as const].entries()) {
      const [x, z] = id === "spawn" ? [0, 5.25] : doors[id];
      const width = (id === "spawn" ? 1.32 : 0.93) + pad;
      const yaw = Math.atan2(x, z);
      const path = new T.PlaneGeometry(width * 2, Math.hypot(x, z)).rotateX(-pi / 2).rotateY(yaw);
      k.add(path, color, [x / 2, h + 0.00065 * (i + 1), z / 2], undefined, 2);
      disc(x, z, width, h + 0.005, color);
    }
  }
  for (const id of doorIds) {
    const [x, z] = doors[id];
    const distance = Math.hypot(x, z);
    for (let i = 0; i < 5; i++) {
      const len = 3.93 + i * 0.68;
      if (len > distance - 1.3) continue;
      k.add(
        new T.PlaneGeometry(0.32, 0.44).rotateX(-pi / 2).rotateY(Math.atan2(x, z)),
        "#ffefba",
        [(x * len) / distance, 0.048, (z * len) / distance],
        undefined,
        2
      );
    }
    for (let i = 0; i < 18; i++) {
      const dx = (random() - 0.5) * 1.58;
      const t = 0.46 + random() * 0.46;
      disc(
        t * x + (dx * z) / distance,
        t * z - (dx * x) / distance,
        0.02 + random() * 0.045,
        0.046,
        "#f7cf82",
        7
      );
    }
  }
  for (let i = 0; i < 75; i++) {
    const a = (2 * i * pi) / 75,
      r = 2.16 + random() * 1.14;
    disc(r * Math.cos(a), r * Math.sin(a), 0.018 + random() * 0.038, 0.047, "#f0c172", 6);
  }
  disc(0, 0, 1.96, 0.053, "#f2ad40");
  disc(0, 0, 1.86, 0.057, "#fffdf1");
  disc(0, 0, 1.69, 0.06, "#76d4cb");
  star(k, [0, 0.063, 0], 1.53, cream, xz);
  star(k, [0, 0.067, 0], 1.31, gold, xz);
  return k.finish();
}

function star(k: Kit, point: XYZ, size: number, color: string, tilt?: XYZ) {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = pi * 0.2 * i,
      r = i % 2 ? size * 0.49 : size;
    const x = r * Math.sin(a),
      y = r * Math.cos(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  k.add(new T.ShapeGeometry(shape), color, point, tilt, 2);
}

export function arch(id: Door) {
  const k = new Kit();
  const hue = paint[id];
  const pale = {
    letters: "#ff9973",
    math: "#4ed9d1",
    memory: "#d7afff",
    patterns: "#ffd059",
    hall: "#7ee9ac",
  }[id];
  const bottom = {
    letters: "#b9435c",
    math: "#2659ac",
    memory: "#683396",
    patterns: "#cf4c37",
    hall: "#226886",
  }[id];
  const depth = 1.75;
  k.cyl([0, 0.045, 0], 2.08, 0.06, shadow, 2.1, 40, 2);
  k.cyl([0, 0.12, 0], 2, 0.14, bottom, 2.04, 40);
  k.cyl([0, 0.23, 0], 1.91, 0.13, cream, 1.98, 40);
  k.cyl([0, 0.307, 0], 1.76, 0.045, pale, 1.8, 40);
  k.cyl([0, 0.338, 0], 1.41, 0.03, hue, 1.45, 40);
  for (const [radius, thickness, color] of [
    [1.63, 0.37, bottom],
    [1.57, 0.35, hue],
    [1.31, 0.1, gold],
    [1.22, 0.046, cream],
  ] as const) {
    const z = radius === 1.63 ? -0.11 : 0.13;
    k.add(new T.TorusGeometry(radius, thickness, 10, 40, pi), color, [0, depth, z]);
    for (const sign of [-1, 1]) k.cyl([sign * radius, 1.03, z], thickness, 1.46, color, thickness, 12);
  }
  for (let i = 1; i < 12; i++) {
    const a = (i * pi) / 12;
    k.ball([1.59 * Math.cos(a), depth + 1.59 * Math.sin(a), 0.47], [0.084, 0.084, 0.085], cream, 1, 2);
  }
  for (const side of [-1, 1]) {
    const x = side * 1.72;
    k.cyl([x, 0.78, 0.08], 0.405, 1.12, hue, 0.48);
    k.cyl([x, 0.51, 0.08], 0.455, 0.29, pale, 0.53);
    k.cyl([x, 0.71, 0.08], 0.46, 0.11, cream, 0.46);
    k.cyl([x, 1.43, 0.08], 0.46, 0.16, gold, 0.46);
    k.cyl([x, 1.63, 0.08], 0.43, 0.26, cream, 0.42);
    k.cyl([x, 1.8, 0.08], 0.45, 0.12, pale, 0.47);
    k.ball([x, 2.08, 0.08], [0.34, 0.34, 0.34], gold, 2);
    k.ball([x - 0.1, 2.18, 0.38], [0.058, 0.064, 0.03], cream, 1, 2);
    for (let i = 0; i < 3; i++) {
      const px = side * (1.59 + i * 0.27);
      k.ball([px, 0.34, 0.52], [0.33, 0.38 + i * 0.1, 0.33], i % 2 ? "#4fba58" : "#8dda46", 1);
      k.ball([px, 0.71 + i * 0.1, 0.69], [0.105, 0.105, 0.1], i % 2 ? gold : cream);
    }
    // Mini pennants give every stop a silhouette from across the island.
    k.cyl([x, 2.96, 0], 0.035, 1.58, "#87482f");
    k.ball([x, 3.78, 0], [0.09, 0.09, 0.09], gold);
    const flag = new T.Shape();
    flag.moveTo(0, 0);
    flag.lineTo(side * 0.57, -0.16);
    flag.lineTo(0, -0.38);
    k.add(new T.ShapeGeometry(flag), hue, [x, 3.66, 0], undefined, 2);
  }
  k.ball([0, 3.47, 0.31], [0.47, 0.47, 0.29], cream, 2);
  star(k, [0, 3.47, 0.63], 0.39, "#ffb102");
  return k.finish();
}
