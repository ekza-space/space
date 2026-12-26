import * as T from "three";
import { Kit, type XYZ, canvasMap, halo, seed } from "../kit";

export const cell = 0.125,
  top = 0.88;
const flat: XYZ = [-Math.PI / 2, 0, 0];
const brass = "#dca765",
  burl = "#653128",
  gold = "#ffd886",
  dark = "#26192a";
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
    z = -1.85;
  ["#355465", "#8c352a", "#1b585a"].forEach((col, i) => {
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
  k.cyl([0, -3.96, 0], 0.99, 6.12, dark, 1.67, 28);
  k.cyl([0, -0.87, 0], 8.36, 0.662, burl, 8.15, 96);
  k.cyl([0, -0.67, 0], 8.44, 0.318, dark, 8.395, 96);
  k.cyl([0, -0.496, 0], 8.407, 0.069, brass, 8.411, 96, 1);
  k.cyl([0, -0.46, 0], 8.371, 0.072, burl, 8.38, 96);
  k.cyl([0, -0.44, 0], 7.584, 0.056, "#0a3b42", 7.58, 96);
  for (const radius of [7.28, 7.52, 7.64, 8.256]) k.ring([0, -0.41, 0], radius, 0.022, brass, flat);
  for (let i = 0; i < 120; i++) {
    const a = (2 * Math.PI * i) / 120;
    k.box([Math.sin(a) * 7.4, -0.407, Math.cos(a) * 7.4], [0.056, 0.012, 0.084], brass, [
      0,
      a + Math.PI / 4,
      0,
    ]);
  }
  // Mitred frame with twin fillets and four compass roses.
  k.box([0, -0.29, 0], [9.32, 0.236, 9.32], dark);
  k.box([0, -0.18, 0], [9.294, 0.048, 9.294], brass);
  k.box([0, -0.092, 0], [9.223, 0.149, 9.223], "#472129");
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
    k.box([x - 3.5, -0.043, z - 3.5], [0.997, 0.086, 0.997], (x + z) % 2 ? "#246672" : "#e9c997");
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
