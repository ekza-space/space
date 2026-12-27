import * as T from "three";
import { Kit, halo, seed } from "../kit";
import { oak, edge, walnut, inset, brass, chalkStone, sandstone, cream, timber, sunlight } from "./materials";
import { courtyard } from "./courtyard";
import { regalia, armillary } from "./details";
import { furnishings } from "./furniture";

function windowBay(k: Kit, x: number) {
  const z = -3.08,
    y = 4.16,
    r = 1.18,
    bottom = 0.97;
  // Cut out the round head. The panes are clear to the buildings and trees
  // outside, including from the ends of the benches.
  const spandrel = new T.Shape();
  spandrel.moveTo(-r, 0);
  spandrel.lineTo(-r, 3.54);
  spandrel.lineTo(r, 3.54);
  spandrel.lineTo(r, 0);
  spandrel.absarc(0, 0, r, 0, Math.PI, false);
  k.add(
    new T.ExtrudeGeometry(spandrel, { depth: 0.14, bevelEnabled: false, curveSegments: 18 }),
    chalkStone,
    [x, y, z - 0.16],
  );
  for (const [radius, thick, col] of [
    [1.347, 0.081, sandstone],
    [1.274, 0.072, cream],
    [1.209, 0.033, sandstone],
    [1.157, 0.041, walnut],
  ] as const) {
    k.add(new T.TorusGeometry(radius, thick, 6, 36, Math.PI), col, [x, y, z]);
    for (const s of [-1, 1])
      k.box([x + s * radius, (y + bottom) / 2, z], [thick * 2, y - bottom, thick * 2], col);
  }
  for (let i = 1; i < 12; i++) {
    const a = (i * Math.PI) / 12;
    k.box([x + 1.32 * Math.cos(a), y + 1.32 * Math.sin(a), z + 0.033], [0.208, 0.015, 0.07], sandstone, [
      0,
      0,
      a,
    ]);
    if (i % 2 === 0)
      k.bar(
        [x + 0.353 * Math.cos(a), y + 0.353 * Math.sin(a), z],
        [x + 1.158 * Math.cos(a), y + 1.158 * Math.sin(a), z],
        0.019,
        walnut,
      );
  }
  k.add(new T.TorusGeometry(0.35, 0.023, 5, 20, Math.PI), walnut, [x, y, z]);
  k.box([x, y + 1.312, z + 0.072], [0.204, 0.384, 0.176], cream);
  for (let i = -2; i <= 2; i++)
    k.box([x + i * 0.394, (y + bottom) / 2, z], [i % 2 ? 0.044 : 0.019, y - bottom, 0.054], walnut);
  for (let i = 1; i <= 5; i++)
    k.box(
      [x, bottom + ((y - bottom) * i) / 5, z],
      [2 * r, i === 5 ? 0.08 : i === 3 ? 0.049 : 0.023, 0.061],
      walnut,
    );
  k.box([x, 0.464, z], [2.65, 0.99, 0.24], sandstone);
  k.box([x, 0.984, z + 0.039], [2.863, 0.136, 0.48], cream);
  halo(k.group, [x, 3.32, z + 0.356], 4.7, 5.9, "#fff4cd", 0.14);
}
function pillar(k: Kit, x: number, z: number) {
  k.box([x, 0.56, z], [0.631, 1.12, 0.657], sandstone);
  k.box([x, 0.6, z + 0.309], [0.525, 0.694, 0.064], chalkStone);
  k.cyl([x, 3.747, z], 0.214, 4.876, chalkStone, 0.263, 24);
  for (let j = 0; j < 20; j++) {
    const a = (Math.PI * j) / 10;
    if (Math.cos(a) < -0.1) continue;
    k.bar(
      [x + 0.25 * Math.sin(a), 1.346, z + 0.25 * Math.cos(a)],
      [x + 0.203 * Math.sin(a), 6.1, z + 0.203 * Math.cos(a)],
      0.019,
      cream,
      0.027,
      6,
    );
  }
  for (const [y, r, h, color] of [
    [0.102, 0.473, 0.204, walnut],
    [0.191, 0.444, 0.05, brass],
    [1.047, 0.465, 0.101, chalkStone],
    [1.169, 0.349, 0.144, cream],
    [1.271, 0.317, 0.055, sandstone],
    [1.322, 0.3, 0.045, cream],
    [6.02, 0.261, 0.052, brass],
    [6.158, 0.282, 0.21, sandstone],
    [6.298, 0.327, 0.072, cream],
    [6.37, 0.367, 0.065, chalkStone],
  ] as const)
    k.cyl([x, y, z], r, h, color, r, 16);
  k.box([x, 6.485, z], [0.8, 0.169, 0.79], cream);
}
function slate(k: Kit, w: Kit) {
  w.box([0, 2.4, -2.61], [6.75, 4.8, 0.726], walnut);
  for (let i = -4; i <= 4; i++) {
    w.box([i * 0.704, 0.435, -2.225], [0.68, 0.78, 0.08], inset);
    w.box([i * 0.704, 0.436, -2.169], [0.59, 0.563, 0.052], oak);
  }
  for (const s of [-1, 1]) {
    w.box([s * 3.052, 2, -2.12], [0.281, 4, 0.273], oak);
    for (let i = -2; i <= 2; i++) w.box([s * 3.052 + i * 0.045, 2, -1.978], [0.021, 3.14, 0.033], walnut);
    for (const h of [0.31, 0.482, 3.48, 3.61]) w.box([s * 3.052, h, -2.063], [0.352, 0.083, 0.237], edge);
    for (const h of [0.403, 3.563]) k.box([s * 3.052, h, -1.931], [0.356, 0.028, 0.032], brass, undefined, 1);
  }
  for (const [height, width, depth, color] of [
    [2.781, 6.026, -2.034, inset],
    [2.673, 5.936, -1.991, edge],
    [2.584, 5.841, -1.954, walnut],
    [2.523, 5.773, -1.938, brass],
  ] as const)
    w.box([0, 2.05, depth], [width, height, 0.088], color);
  w.box([0, 0.756, -1.842], [6.068, 0.078, 0.279], walnut);
  k.box([0, 0.806, -1.733], [6.046, 0.028, 0.035], brass);
  for (let j = 0; j < 3; j++)
    k.box([1.67 + j * 0.148, 0.809, -1.795], [0.119, 0.022, 0.023], [cream, "#f7ca78", "#a7d6cf"][j], [
      0,
      0.1 * j,
      0,
    ]);
  k.box([2.399, 0.831, -1.782], [0.272, 0.056, 0.118], inset);
  w.box([2.399, 0.866, -1.782], [0.26, 0.021, 0.117], edge);
  w.box([0, 4.077, -2.217], [6.33, 1.079, 0.13], oak);
  w.box([0, 4.163, -2.14], [6.145, 0.628, 0.017], walnut);
  for (const [y, h, depth, col] of [
    [0.139, 0.165, 0.29, inset],
    [0.263, 0.059, 0.321, edge],
    [3.541, 0.115, 0.347, oak],
    [3.632, 0.09, 0.478, edge],
    [3.694, 0.03, 0.472, brass],
    [3.777, 0.117, 0.259, inset],
    [4.542, 0.099, 0.321, edge],
    [4.664, 0.121, 0.389, walnut],
    [4.767, 0.089, 0.51, edge],
    [4.824, 0.027, 0.539, brass],
  ] as const)
    w.box([0, y, -2.135], [6.516, h, depth], col);
  for (let i = -16; i <= 16; i++) w.box([i * 0.187, 4.617, -1.983], [0.083, 0.112, 0.174], oak);
  for (const x of [-1.56, 1.56]) {
    k.box([x, 3.492, -1.86], [2.463, 0.049, 0.169], inset);
    k.box([x, 3.464, -1.838], [2.414, 0.021, 0.108], "#ffe1a1", undefined, 2);
    halo(k.group, [x, 3.424, -1.731], 2.96, 0.29, "#ffdc92", 0.38);
  }
}
function library(k: Kit, w: Kit, side: number) {
  const r = seed(712 + side);
  for (let i = 0; i < 5; i++) {
    const z = -1.52 + 2.94 * i,
      x = side * 6.86;
    w.box([x, 2.03, z], [0.427, 4.067, 2.92], inset);
    for (let j = 0; j < 6; j++) {
      const y = 0.38 + j * 0.578;
      w.box([x - side * 0.198, y, z], [0.44, 0.077, 2.886], oak);
      let offset = -1.312;
      while (offset < 1.216) {
        const h = 0.316 + r() * 0.181,
          width = 0.085 + r() * 0.094;
        w.box(
          [x - side * 0.264, y + h / 2 + 0.033, z + offset + width / 2],
          [0.26, h, width - 0.008],
          ["#7b583c", "#30413c", "#743731", "#53331d", "#957744", "#35414d"][Math.floor(r() * 6)],
        );
        if (r() > 0.55)
          k.box([x - side * 0.397, y + 0.117, z + offset + width / 2], [0.009, 0.017, width - 0.025], brass);
        offset += width;
      }
    }
    for (const y of [0.196, 3.91, 4.05]) w.box([x - side * 0.16, y, z], [0.61, 0.14, 2.981], walnut);
    w.box([x - side * 0.475, 4.04, z], [0.02, 0.023, 2.915], brass);
    w.box([x - side * 0.298, 2.036, z + 1.441], [0.334, 4.04, 0.183], oak);
    k.box([side * 7.048, 5.826, z], [0.24, 3.96, 2.974], chalkStone);
    k.box([side * 6.894, 5.42, z + 1.438], [0.43, 2.765, 0.391], sandstone);
  }
}
function architecture(k: Kit, w: Kit) {
  k.box([0, 4.19, -3.18], [8.014, 8.4, 0.225], chalkStone);
  for (const s of [-1, 1]) {
    windowBay(k, s * 5.053);
    pillar(k, s * 3.593, -2.594);
    pillar(k, s * 6.455, -2.81);
    k.box([s * 6.709, 4, -3.192], [0.956, 8, 0.255], chalkStone);
    library(k, w, s);
    for (let i = 0; i < 5; i++) {
      const z = -1.2 + i * 2.85;
      k.bar([s * 5.98, 7.53, z], [s * 5.98, 4.92, z], 0.014, brass);
      for (const h of [4.689, 4.96]) {
        k.cyl([s * 5.98, h, z], 0.178, 0.054, brass, 0.201, 20, 1);
      }
      k.ball([s * 5.98, 4.814, z], [0.183, 0.214, 0.183], "#fff4cf", 2, 2);
      halo(k.group, [s * 5.98, 4.831, z], 1.27, 1.53, "#ffdc98", 0.46);
    }
  }
  k.box([0, 6.844, -2.969], [14.5, 0.612, 0.55], sandstone);
  // Coffered ceiling and the back gallery are also visible from the XR seats.
  w.box([0, 7.82, 3.61], [14.4, 0.22, 14.4], walnut);
  for (let i = -4; i <= 4; i++) w.box([i * 1.637, 7.663, 3.65], [0.145, 0.191, 14.5], oak);
  for (let i = 0; i < 9; i++) {
    const z = -2.82 + 1.642 * i;
    w.box([0, 7.509, z], [14.21, 0.272, 0.219], oak);
    k.box([0, 7.371, z], [14.21, 0.012, 0.097], brass);
    for (const s of [-1, 1]) w.bar([s * 6.84, 6.416, z], [s * 5.414, 7.472, z], 0.093, walnut, 0.139, 6);
  }
  for (const y of [6.578, 6.755, 7.123]) k.box([0, y, -2.997], [14.22, 0.127, 0.876], cream);
  w.box([0, 3.74, 10.64], [14.4, 8.3, 0.16], oak);
  for (let i = -5; i <= 5; i++) w.box([i * 1.22, 3.74, 10.48], [0.122, 8.3, 0.195], walnut);
}

export function lectureTheatre() {
  const k = new Kit(),
    w = new Kit();
  courtyard(k.group);
  architecture(k, w);
  slate(k, w);
  regalia(k, w);
  armillary(k, w);
  furnishings(k, w);
  k.group.add(timber(w));
  sunlight(k.group);
  return k.finish();
}
