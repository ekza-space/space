import * as T from "three";
import { Kit, halo } from "../kit";
import { organ } from "./organ";
import { parquet } from "./parquet";

const gold = "#d7a65a",
  stone = "#e4d4b8",
  ivory = "#ffefd1",
  plaster = "#a59c86",
  shadow = "#73634d",
  oak = "#563224",
  velvet = "#651f25";
function windowBay(k: Kit, x: number) {
  const sill = 1.02,
    spring = 5.28,
    r = 1.07;
  const h = spring - sill;
  k.box([x, spring - h / 2, 0.055], [r * 2, h, 0.036], "#fff4d8", undefined, 2);
  k.add(new T.CircleGeometry(r, 32, 0, Math.PI), "#fff5dc", [x, spring, 0.077], undefined, 2);
  for (const [radius, thickness, color] of [
    [1.23, 0.12, stone],
    [1.12, 0.036, gold],
    [1.04, 0.04, shadow],
  ] as const) {
    k.add(new T.TorusGeometry(radius, thickness, 6, 32, Math.PI), color, [x, spring, 0.12]);
    for (const sign of [-1, 1])
      k.box([x + radius * sign, spring - h / 2, 0.12], [thickness * 2, h, thickness * 2], color);
  }
  k.box([x, sill, 0.15], [2.67, 0.16, 0.3], stone);
  k.box([x, spring + 1.23, 0.21], [0.21, 0.39, 0.2], ivory);
  for (let i = 1; i < 8; i++) {
    const a = (i * Math.PI) / 8;
    k.bar(
      [x, spring, 0.104],
      [x + Math.cos(a) * r, spring + Math.sin(a) * r, 0.104],
      0.018,
      plaster,
      0.018,
      5,
    );
  }
  k.add(new T.TorusGeometry(0.44, 0.024, 5, 20, Math.PI), plaster, [x, spring, 0.126]);
  for (let i = 0; i < 6; i++)
    k.box([x, spring - (h * i) / 6, 0.115], [r * 2, i % 3 === 0 ? 0.077 : 0.036, 0.055], plaster);
  for (let i = -1; i <= 1; i++)
    k.box([x + (i * r) / 2, spring - h / 2, 0.122], [i ? 0.032 : 0.069, h, 0.064], plaster);
  // Gather the velvet at the tiebacks, opening up the centre panes.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const hem = x + s * (0.73 + i * 0.083),
        tie = x + s * (1.04 + i * 0.038);
      const z = i % 2 ? 0.28 : 0.34;
      const cloth = ["#571b21", "#8d3030", "#481a1d", "#742629"][i % 4];
      k.bar([hem, 0.42, z], [tie, 2.38, z], 0.085, cloth, 0.039, 6);
      k.bar([tie, 2.38, z], [hem, 6.65, z], 0.042, cloth, 0.09, 6);
    }
    k.box([x + s * 1.17, 2.38, 0.36], [0.36, 0.096, 0.18], gold);
  }
  halo(k.group, [x, 3.98, 0.61], 4.7, 7.85, "#ffdfaa", 0.22);
}

function column(k: Kit, x: number) {
  k.box([x, 0.58, 0.21], [0.72, 1.16, 0.52], stone);
  k.box([x, 0.62, 0.483], [0.55, 0.72, 0.034], plaster);
  k.box([x, 0.62, 0.5], [0.49, 0.65, 0.028], stone);
  k.cyl([x, 3.84, 0.22], 0.235, 5.25, ivory, 0.295, 20, 1);
  for (const [y, r, h, col] of [
    [0.12, 0.46, 0.24, shadow],
    [1.16, 0.417, 0.14, ivory],
    [1.28, 0.34, 0.12, plaster],
    [1.36, 0.32, 0.052, gold],
    [6.26, 0.27, 0.078, gold],
    [6.37, 0.32, 0.133, stone],
    [6.55, 0.39, 0.24, ivory],
    [6.71, 0.46, 0.097, gold],
  ] as const)
    k.cyl([x, y, 0.22], r, h, col, r, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 7;
    k.bar(
      [x + Math.cos(a) * 0.292, 1.36, 0.22 + Math.sin(a) * 0.292],
      [x + Math.cos(a) * 0.234, 6.25, 0.22 + Math.sin(a) * 0.234],
      0.016,
      stone,
      0.014,
      5,
    );
  }
}

function facade(side: boolean) {
  const k = new Kit();
  const strip = (y: number, h: number, d: number, c: string) => k.box([0, y, d / 2], [15.2, h, d], c);
  k.box([0, 4, -0.14], [15.4, 8, 0.28], "#baaf97");
  strip(0.55, 1.1, 0.05, oak);
  strip(0.14, 0.28, 0.16, "#321c16");
  strip(1.09, 0.075, 0.15, gold);
  for (let i = -9; i <= 9; i++) k.box([i * 0.8, 0.65, 0.06], [0.69, 0.67, 0.092], "#683e2c");
  for (const [y, h, d, c] of [
    [6.88, 0.27, 0.42, stone],
    [7.08, 0.12, 0.51, ivory],
    [7.35, 0.42, 0.29, plaster],
    [7.51, 0.05, 0.38, gold],
    [7.65, 0.18, 0.54, stone],
    [7.85, 0.3, 0.76, ivory],
  ] as const)
    strip(y, h, d, c);
  for (let i = -31; i <= 31; i++) k.box([i * 0.24, 7.21, 0.338], [0.11, 0.16, 0.16], stone);
  for (const s of [-1, 1]) {
    windowBay(k, s * 4.68);
    for (const x of [3.02, 6.36, 7.02]) column(k, s * x);
  }
  if (side) {
    windowBay(k, 0);
    for (const x of [-1.66, 1.66]) column(k, x);
    // Dress circle with a turned balustrade above a projecting entablature.
    for (const [y, h, d, c] of [
      [2.55, 0.14, 1.06, shadow],
      [2.68, 0.22, 1.2, stone],
      [2.79, 0.042, 1.23, gold],
      [2.89, 0.16, 1.32, ivory],
      [2.99, 0.052, 1.36, gold],
    ] as const)
      strip(y, h, d, c);
    k.box([0, 3.68, 1.22], [15.2, 0.1, 0.19], oak);
    k.box([0, 3.606, 1.22], [15.2, 0.058, 0.164], gold);
    for (let i = -35; i <= 35; i++) {
      const x = i * 0.213;
      if (i % 7 === 0) k.box([x, 3.32, 1.22], [0.18, 0.66, 0.2], ivory);
      else {
        k.cyl([x, 3.17, 1.22], 0.072, 0.33, stone, 0.038, 7);
        k.cyl([x, 3.46, 1.22], 0.036, 0.27, ivory, 0.07, 7);
      }
    }
  } else {
    for (const s of [-1, 1]) {
      column(k, s * 2.39);
      // Wall lights flank the organ and the doors opposite it.
      const x = s * 3.03;
      k.cyl([x, 2.13, 0.53], 0.046, 0.69, gold, 0.077, 10, 1);
      for (const d of [-1, 1]) {
        k.bar([x, 2.08, 0.54], [x + d * 0.16, 2.23, 0.69], 0.026, gold);
        k.cyl([x + d * 0.16, 2.26, 0.69], 0.077, 0.09, gold, 0.043, 8, 1);
        k.ball([x + d * 0.16, 2.41, 0.69], [0.071, 0.154, 0.071], "#fff3c9", 1, 2);
      }
      halo(k.group, [x, 2.41, 0.84], 1.72, 2.42, "#ffbe56", 0.57);
    }
  }
  return k.finish();
}

function chandelier(k: Kit, x: number, y: number, z: number) {
  k.cyl([x, (8 + y) / 2, z], 0.023, 8 - y, gold);
  k.cyl([x, y + 0.38, z], 0.07, 0.91, gold, 0.17, 12, 1);
  for (const [r, h] of [
    [0.62, 0.14],
    [0.32, 0.68],
    [0.23, -0.24],
  ]) {
    k.ring([x, y + h, z], r, 0.037, gold, [-Math.PI / 2, 0, 0]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * i) / 6,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const px = x + 0.62 * dx,
      pz = z + 0.62 * dz;
    k.bar([x, y - 0.16, z], [px, y + 0.14, pz], 0.024, gold);
    k.bar([px, y + 0.14, pz], [x + 0.23 * dx, y + 0.96, z + 0.23 * dz], 0.012, stone);
    k.cyl([px, y + 0.335, pz], 0.052, 0.17, ivory, 0.046, 8);
    k.cyl([px, y + 0.26, pz], 0.043, 0.21, gold, 0.065, 8, 1);
    k.ball([px, y + 0.504, pz], [0.059, 0.124, 0.059], "#fffde4", 1, 2);
    k.ball([px, y - 0.007, pz], [0.028, 0.137, 0.028], ivory, 0, 1);
    k.ball([x + 0.236 * dx, y - 0.36, z + 0.236 * dz], [0.041, 0.16, 0.041], ivory, 0, 1);
  }
  k.ball([x, y - 0.48, z], [0.088, 0.159, 0.088], gold, 1, 1);
  halo(k.group, [x, y + 0.44, z + 0.67], 2.65, 1.67, "#ffbd5b", 0.48);
  halo(k.group, [x, y + 0.44, z + 0.7], 1.68, 0.54, "#ffdd9c", 0.35);
}

// Shade recessed panels, cornices and the apron of the gallery once at
// construction. Shared wall geometry only needs a single pass.
function shade(root: T.Object3D) {
  const processed = new Set<T.BufferGeometry>();
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material.isMeshBasicMaterial || processed.has(o.geometry)) return;
    processed.add(o.geometry);
    const { color, position } = o.geometry.attributes;
    if (!color) return;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      const falloff = Math.min(1, Math.max(0, y / 2.5));
      let light = 0.28 + 0.72 * falloff;
      if (z >= 0 && z < 0.5) {
        const reveal = Math.min(1, z * 2.7);
        light *= 0.54 + 0.46 * reveal;
        light *= 0.72 + 0.28 * Math.min(1, Math.abs(y - 6.7));
      }
      if (z < -6) light *= 0.83 + 0.17 * Math.cos(x * 3.1);
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
    }
  });
}

function seating(k: Kit) {
  for (const s of [-1, 1])
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 12; i++) {
        const x = s * (6.03 + row * 0.81),
          z = (i - 5.5) * 0.64;
        k.box([x, 0.4, z], [0.48, 0.085, 0.53], oak);
        k.box([x, 0.485, z], [0.48, 0.113, 0.52], velvet);
        k.box([x + s * 0.21, 0.727, z], [0.08, 0.61, 0.53], oak, [0, 0, -s * 0.104]);
        k.box([x + s * 0.17, 0.807, z], [0.093, 0.393, 0.46], velvet, [0, 0, -s * 0.104]);
        for (const a of [-1, 1])
          for (const b of [-1, 1]) k.box([x + a * 0.196, 0.19, z + b * 0.21], [0.046, 0.39, 0.046], oak);
      }
}

export function conservatory() {
  const k = new Kit();
  const sides = facade(true),
    back = facade(false);
  sides.position.x = -7.55;
  sides.rotation.y = Math.PI / 2;
  back.position.z = -7.55;
  const right = sides.clone(),
    front = back.clone();
  right.position.x = 7.55;
  right.rotation.y = -Math.PI / 2;
  front.position.z = 7.55;
  front.rotation.y = Math.PI;
  k.group.add(sides, right, back, front, parquet());
  k.box([0, 8.07, 0], [15.4, 0.15, 15.4], stone);
  for (const s of [-1, 1]) {
    k.box([0, 7.95, s * 5.86], [12, 0.12, 0.18], gold);
    k.box([s * 5.86, 7.95, 0], [0.18, 0.12, 12], gold);
    for (const z of [-5.66, 5.66]) chandelier(k, s * 3.22, 3.36, z);
  }
  for (const r of [1, 1.25, 2.8, 2.96, 5.26]) k.ring([0, 7.96, 0], r, 0.066, gold, [-Math.PI / 2, 0, 0]);
  // Double doors and gilded frames face the instrument opposite the organ.
  for (const s of [-1, 1]) {
    k.box([s * 0.87, 1.66, 7.31], [1.74, 3.32, 0.23], oak);
    for (const y of [0.91, 2.43]) {
      k.box([s * 0.87, y, 7.18], [1.42, 1.32, 0.078], gold);
      k.box([s * 0.87, y, 7.14], [1.37, 1.27, 0.063], "#71462d");
    }
    k.ball([s * 0.19, 1.57, 7.08], [0.066, 0.066, 0.089], gold);
  }
  k.box([0, 3.36, 7.22], [3.93, 0.19, 0.52], stone);
  k.ring([0, 5.15, 7.22], 1.22, 0.082, gold);
  k.ring([0, 5.15, 7.22], 1.14, 0.055, ivory);
  k.cyl([0, 5.15, 7.23], 1.13, 0.14, "#38403c", 1.13, 48, 0, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.box([Math.sin(a), 5.15 + Math.cos(a), 7.14], [0.035, 0.13, 0.04], gold, [0, 0, -a]);
  }
  k.bar([0, 5.15, 7.11], [0.48, 5.51, 7.11], 0.037, ivory);
  k.bar([0, 5.15, 7.11], [-0.72, 5.59, 7.11], 0.025, ivory);
  seating(k);
  const pipes = new Kit();
  organ(pipes);
  const instrument = pipes.finish();
  instrument.scale.set(0.92, 0.84, 0.9);
  instrument.position.z = -0.66;
  k.group.add(instrument);
  const hall = k.finish();
  // The sun represents window light. Only movable stage objects cast into
  // the shadow map so that the ceiling doesn't eclipse the whole stage.
  shade(hall);
  hall.traverse((o) => {
    o.castShadow = false;
  });
  return hall;
}
