import { lightSquare, darkSquare, walnut, rail } from "./joinery";
import * as T from "three";
import { Kit, type XYZ, canvasMap, halo, seed } from "../kit";

export const cell = 0.125,
  top = 0.88;
const flat: XYZ = [-Math.PI / 2, 0, 0];
const brass = "#c39a63",
  burl = walnut,
  gold = "#ffd886",
  dark = rail;
function lamp(k: Kit) {
  const x = -5.87,
    z = -2.46;
  k.cyl([x, -0.32, z], 0.73, 0.19, dark, 0.84, 36);
  k.cyl([x, -0.198, z], 0.56, 0.087, brass, 0.735, 36, 1);
  k.cyl([x, -0.11, z], 0.327, 0.11, brass, 0.534, 24, 1);
  k.cyl([x, 0.882, z], 0.073, 1.9, brass, 0.135, 16, 1);
  for (const [y, r] of [
    [0.23, 0.149],
    [0.11, 0.185],
    [1.68, 0.17],
    [1.82, 0.198],
  ])
    k.ball([x, y, z], [r, 0.12, r], brass, 2, 1);
  for (const s of [-1, 1]) {
    k.bar([x, 1.49, z], [x + s * 0.843, 1.93, z], 0.043, brass, 0.045, 10, 1);
    k.bar([x + s * 0.843, 1.91, z], [x + s * 0.843, 2.38, z], 0.043, brass, 0.045, 10, 1);
    k.ball([x + s * 0.823, 2.34, z], [0.115, 0.103, 0.103], brass, 1, 1);
  }

  k.cyl([x, 2.49, z], 0.452, 1.56, "#046452", 0.452, 14, 1, [0, 0, Math.PI / 2]);
  k.box([x, 2.29, z], [1.56, 0.29, 0.9], "#066650");
  for (const s of [-1, 1]) k.ring([x + s * 0.76, 2.49, z], 0.455, 0.022, brass, [0, Math.PI / 2, 0]);
  k.box([x, 2.143, z], [1.59, 0.055, 0.924], brass, undefined, 1);
  k.box([x, 2.101, z], [1.53, 0.049, 0.89], "#fff5b0", undefined, 2);
  k.bar([x + 0.526, 2.095, z + 0.19], [x + 0.526, 1.12, z + 0.19], 0.012, brass);
  k.ball([x + 0.526, 1.116, z + 0.19], [0.068, 0.09, 0.068], gold);
  halo(k.group, [x, 1.985, z + 0.12], 3.7, 2.47, "#ffbb6e", 0.51);
}

function books(k: Kit) {
  const x = 5.94,
    z = 1.78;
  ["#513935", "#964c35", "#2c4b40"].forEach((col, i) => {
    const y = -0.257 + i * 0.311,
      a = [0.24, 0.06, 0.147][i];
    k.box([x, y, z], [1.79, 0.245, 2.24], "#e6c690", [0, a, 0]);
    for (const dy of [-0.138, 0.138]) k.box([x, y + dy, z], [1.844, 0.056, 2.31], col, [0, a, 0]);
    k.box([x - 0.888 * Math.cos(a), y, z + 0.888 * Math.sin(a)], [0.108, 0.303, 2.29], col, [0, a, 0]);
    k.box([x, y + 0.17, z], [1.53, 0.007, 2], brass, [0, a, 0]);
    k.box([x, y + 0.178, z], [1.49, 0.008, 1.96], col, [0, a, 0]);
  });
  const a = x + 0.03,
    b = z - 0.15;
  for (const y of [0.6, 2.17]) {
    k.cyl([a, y, b], 0.544, 0.104, dark, 0.544, 24);
    k.ring([a, y, b], 0.54, 0.022, brass, flat);
    k.cyl([a, y + 0.061, b], 0.435, 0.027, brass, 0.498, 24, 1);
  }
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.571 + 0.45,
      dx = Math.sin(angle) * 0.467,
      dz = Math.cos(angle) * 0.467;
    k.bar([a + dx, 0.61, b + dz], [a + dx, 2.203, b + dz], 0.034, brass, 0.038, 9, 1);
    k.ball([a + dx, 2.25, b + dz], [0.073, 0.07, 0.073], brass, 1, 1);
  }
  k.cyl([a, 0.824, b], 0.018, 0.294, "#fdb054", 0.331, 20);
  k.cyl([a, 1.644, b], 0.221, 0.444, gold, 0.024, 20);
  k.bar([a, 0.96, b], [a, 1.45, b], 0.009, gold);
  const glass = new T.Mesh(
    new T.LatheGeometry(
      [
        [0.296, 0.683],
        [0.36, 0.826],
        [0.339, 0.982],
        [0.041, 1.353],
        [0.041, 1.436],
        [0.332, 1.81],
        [0.36, 2.006],
        [0.299, 2.117],
      ].map(([r, h]) => new T.Vector2(r, h)),
      20,
    ),
    new T.MeshPhongMaterial({
      color: "#94ecfe",
      shininess: 62,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  glass.position.set(a, 0, b);
  k.group.add(glass);
}

export function table() {
  const k = new Kit();
  // The playing desk is broader than a lobby table to leave room for the
  // lamp and books. The playing surface keeps its eight-unit hit area.
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      k.bar([x * 7.18, -7.04, z * 5.35], [x * 6.78, -0.9, z * 5.07], 0.26, dark, 0.38, 8);
    }
  }
  k.box([0, -1.26, 0], [14.14, 0.86, 10.77], dark);
  k.box([0, -0.773, 0], [15.58, 0.44, 11.84], burl);
  k.box([0, -0.515, 0], [15.46, 0.085, 11.72], brass);
  k.box([0, -0.463, 0], [15.38, 0.076, 11.64], burl);
  k.box([0, -0.44, 0], [14.93, 0.056, 11.21], "#304036");
  for (const s of [-1, 1]) {
    k.box([s * 7.29, -0.413, 0], [0.019, 0.015, 10.84], brass);
    k.box([0, -0.413, s * 5.42], [14.58, 0.015, 0.019], brass);
  }
  halo(k.group, [0, -6.99, 0], 24, 21, "#241811", 0.77, true);
  // Mitred frame with twin fillets and four compass roses.
  k.box([0, -0.29, 0], [9.32, 0.236, 9.32], dark);
  k.box([0, -0.18, 0], [9.294, 0.048, 9.294], brass);
  k.box([0, -0.092, 0], [9.223, 0.149, 9.223], "#39271e");
  for (const w of [4.041, 4.478, 4.529]) {
    for (const s of [-1, 1]) {
      k.box([s * w, -0.016, 0], [0.021, 0.014, 2 * w], brass);
      k.box([0, -0.016, s * w], [2 * w, 0.014, 0.021], brass);
    }
  }
  for (const x of [-4.26, 4.26])
    for (const z of [-4.26, 4.26]) {
      k.ring([x, -0.004, z], 0.141, 0.014, brass, flat);
      for (const a of [0, Math.PI / 2]) k.box([x, 0.002, z], [0.044, 0.01, 0.34], gold, [0, a, 0]);
    }
  for (let i = 0; i < 64; i++) {
    const x = i % 8,
      z = Math.floor(i / 8);
    k.box([x - 3.5, -0.043, z - 3.5], [0.997, 0.086, 0.997], (x + z) % 2 ? darkSquare : lightSquare);
  }
  lamp(k);
  books(k);
  return k.finish();
}

export function labels(flip: boolean) {
  const map = canvasMap(1024, 1024),
    c = map.image.getContext("2d")!;
  c.font = "bold 33px Georgia, serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#ffdda0";
  for (let i = 0; i < 8; i++) {
    const pos = 512 + ((i - 3.5) * 1024) / 9.2;
    const label = flip ? 7 - i : i;
    for (const v of [38, 986]) {
      c.fillText("abcdefgh"[label], pos, v);
      c.fillText(String(8 - label), v, pos);
    }
  }
  // A faint vein through each square breaks up the uniform flat colours.
  const rng = seed(721);
  c.lineWidth = 0.85;
  for (let i = 0; i < 680; i++) {
    const x = 69 + rng() * 881;
    c.strokeStyle = i % 3 ? "#5f221407" : "#fff7df0e";
    c.beginPath();
    c.moveTo(x, 68);
    c.bezierCurveTo(x - 25 + rng() * 49, 272, x + 26 - rng() * 44, 688, x, 956);
    c.stroke();
  }
  map.needsUpdate = true;
  return map;
}
