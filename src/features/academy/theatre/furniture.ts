import { Kit, seed, type XYZ } from "../kit";
import { bank, tiers } from "./places";
import { oak, edge, walnut, inset, brass, leather } from "./materials";

const bindings = ["#732e28", "#29443c", "#403e46", "#936c43", "#385052"];

function desk(k: Kit, w: Kit, row: number, side: number) {
  const { at, yaw } = bank(row, side);
  const rot: XYZ = [0, yaw, 0];
  const r = seed(363 + side * 64 + row * 196);
  w.box(at(0, 0.375, -0.56), [3.85, 0.74, 0.1], walnut, rot);
  w.box(at(0, 0.71, -0.51), [3.97, 0.095, 0.64], oak, rot);
  w.box(at(0, 0.762, -0.51), [3.94, 0.014, 0.61], edge, rot);
  w.box(at(0, 0.787, -0.78), [3.94, 0.048, 0.045], walnut, rot);
  w.box(at(0, 0.696, -0.184), [3.95, 0.065, 0.028], walnut, rot);
  k.box(at(0, 0.717, -0.165), [3.95, 0.009, 0.012], brass, rot, 1);
  for (const s of [-1, 1]) {
    const u = s * 1.897;
    w.box(at(u, 0.357, -0.46), [0.115, 0.71, 0.46], oak, rot);
    w.box(at(u, 0.05, -0.46), [0.16, 0.098, 0.5], walnut, rot);
  }
  for (const x of [-1.44, -0.48, 0.48, 1.44]) {
    w.box(at(x, 0.28, 0.05), [0.45, 0.46, 0.24], inset, rot);
    k.box(at(x, 0.415, 0.012), [0.78, 0.09, 0.465], leather, rot);
    const back: XYZ = [-0.12, yaw, 0];
    w.box(at(x, 0.67, 0.29), [0.847, 0.635, 0.109], walnut, back);
    w.box(at(x, 0.701, 0.347), [0.755, 0.459, 0.028], edge, back);
    w.box(at(x, 0.701, 0.366), [0.698, 0.403, 0.016], oak, back);
    k.box(at(x, 0.747, 0.222), [0.74, 0.407, 0.071], leather, back);
    w.box(at(x, 1.001, 0.329), [0.872, 0.058, 0.15], oak, rot);
    k.box(at(x, 0.95, 0.392), [0.786, 0.01, 0.012], brass, rot, 1);
    if (r() < 0.32) continue;
    const a = yaw + (r() - 0.5) * 0.49;
    if (r() < 0.48) {
      // A folded folio, centre crease and pencil.
      for (const s of [-1, 1]) {
        k.box(at(x + s * 0.115, 0.79, -0.49), [0.226, 0.022, 0.289], "#f0e2bc", [0, yaw, -s * 0.052]);
        for (let l = 0; l < 6; l++)
          k.box(
            at(x + s * 0.115, 0.805, -0.56 + l * 0.026),
            [0.13 + r() * 0.042, 0.003, 0.004],
            "#ae9b7e",
            rot,
          );
      }
      k.bar(at(x + 0.23, 0.784, -0.31), at(x + 0.31, 0.784, -0.55), 0.008, "#d19746", 0.008, 6);
    } else {
      const spine = bindings[Math.floor(r() * bindings.length)];
      k.box(at(x, 0.778, -0.53), [0.312, 0.013, 0.381], spine, [0, a, 0]);
      k.box(at(x, 0.807, -0.53), [0.303, 0.046, 0.362], "#e8c994", [0, a, 0]);
      k.box(at(x, 0.837, -0.53), [0.312, 0.013, 0.381], spine, [0, a, 0]);
      k.box(at(x, 0.845, -0.55), [0.073, 0.003, 0.049], brass, [0, a, 0], 1);
    }
  }
}

function lectern(k: Kit, w: Kit) {
  const x = 3.46,
    z = -0.79;
  w.box([x, 0.111, z], [1.32, 0.145, 0.847], walnut);
  w.box([x, 0.615, z], [1.16, 0.944, 0.701], oak);
  w.box([x, 0.619, z + 0.364], [0.87, 0.695, 0.036], inset);
  w.box([x, 0.619, z + 0.393], [0.813, 0.64, 0.041], oak);
  for (const s of [-1, 1]) {
    w.box([x + s * 0.526, 0.61, z + 0.361], [0.112, 0.914, 0.12], edge);
    k.box([x + s * 0.526, 0.61, z + 0.426], [0.014, 0.823, 0.019], brass, undefined, 1);
  }
  w.box([x, 1.068, z], [1.306, 0.123, 0.845], walnut);
  w.box([x, 1.153, z], [1.39, 0.064, 0.877], edge);
  for (let m = 0; m < 3; m++) {
    const ang: XYZ = [0, 0.13 * m - 0.19, 0];
    k.box([x - 0.28, 1.225 + m * 0.079, z], [0.475, 0.072, 0.325], "#e8cfaa", ang);
    k.box([x - 0.28, 1.267 + m * 0.079, z], [0.49, 0.018, 0.34], bindings[m], ang);
  }
  // Banker's lamp with a curved green shade.
  const lx = x + 0.34;
  k.cyl([lx, 1.22, z], 0.081, 0.065, brass, 0.163, 24, 1);
  k.cyl([lx, 1.46, z], 0.016, 0.46, brass, 0.026, 12, 1);
  for (const s of [-1, 1]) {
    k.bar([lx, 1.59, z], [lx + s * 0.238, 1.714, z + 0.08], 0.013, brass);
    k.ball([lx + s * 0.238, 1.714, z + 0.08], [0.029, 0.029, 0.029], brass, 1, 1);
  }
  k.cyl([lx, 1.734, z + 0.08], 0.108, 0.447, "#10553c", 0.108, 24, 1, [0, 0, Math.PI / 2]);
  k.box([lx, 1.66, z + 0.112], [0.428, 0.042, 0.183], "#ffedb4", undefined, 2);
  k.box([lx, 1.688, z + 0.11], [0.452, 0.011, 0.183], brass);
}

export function furnishings(k: Kit, w: Kit) {
  const r = seed(733);
  w.box([0, -0.074, 3.8], [16, 0.12, 16], inset);
  for (let i = 0; i < 54; i++)
    w.box(
      [-7.42 + i * 0.28, -0.022, 3.8],
      [0.277, 0.044, 16],
      ["#a7794b", "#b88755", "#bc905f", "#af8253"][Math.floor(r() * 4)],
    );
  for (let row = 0; row < tiers.length; row++) {
    const y = tiers[row],
      z = 2.03 + row * 1.56;
    if (y) w.box([0, y / 2, z], [14.68, y, 1.56], oak);
    k.box([0, y + 0.009, z], [1.23, 0.017, 1.559], "#732f2a");
    for (const s of [-1, 1]) {
      desk(k, w, row, s);
      for (const x of [0.519, 0.559]) k.box([x * s, y + 0.019, z], [0.012, 0.003, 1.559], brass);
      w.box([3.52 * s, y + 0.012, z - 0.755], [5.82, 0.024, 0.052], edge);
    }
  }
  lectern(k, w);
}
