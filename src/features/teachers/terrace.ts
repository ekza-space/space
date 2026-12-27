import * as T from "three";
import { Kit, halo, seed, canvasMap, type XYZ } from "../academy/kit";

const stone = "#ead4af",
  milk = "#fff0d4",
  bronze = "#96542d",
  ochre = "#dc9946",
  blue = "#143754",
  jade = "#227e83",
  flat: XYZ = [-Math.PI / 2, 0, 0];
export const columns = Array.from({ length: 14 }, (_, i) => {
  const a = ((i - 6.5) * Math.PI) / 9;
  return [Math.sin(a) * 11.8, -Math.cos(a) * 11.8] as const;
});
export const plinth: XYZ = [-2.22, 0, -1.34];
export const dais: XYZ = [2.22, 0, -1.34];

function inscription(root: T.Group, text: string, y: number) {
  const map = canvasMap(1024, 180),
    g = map.image.getContext("2d")!;
  g.fillStyle = "#15344d";
  g.fillRect(0, 0, 1024, 180);
  g.strokeStyle = "#dba968";
  g.lineWidth = 7;
  g.strokeRect(6, 6, 1012, 168);
  g.font = "bold 102px Georgia, serif";
  g.fillStyle = "#ffe19c";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 512, 96, 966);
  const plaque = new T.Mesh(
    new T.PlaneGeometry(1.95, 0.35),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  plaque.position.set(0, y, 0.82);
  root.add(plaque);
}

// A static, carved bust on a stepped limestone base.
function monument() {
  const k = new Kit(),
    beard = "#ccb595",
    shadow = "#91785f";
  k.cyl([0, 0.09, 0], 1.53, 0.18, stone, 1.58, 12);
  k.cyl([0, 0.24, 0], 1.29, 0.15, bronze, 1.32, 12, 1);
  k.box([0, 0.8, 0], [2.12, 1.04, 1.6], stone);
  for (const y of [0.36, 1.21, 1.31]) k.box([0, y, 0], [2.32, 0.08, 1.77], y === 1.21 ? ochre : milk);
  inscription(k.group, "Σ Ω Κ Ρ Α Τ Η Σ", 0.78);
  k.cyl([0, 1.52, 0], 0.73, 0.34, stone, 0.95, 24);
  k.ball([0, 1.94, -0.03], [1.26, 0.49, 0.59], milk, 1);
  k.cyl([0, 2.38, 0], 0.4, 0.85, stone, 0.7, 12);
  for (let i = 0; i < 6; i++)
    k.bar([-1 + i * 0.086, 2.11, -0.03], [0.42 + i * 0.12, 1.63, 0.32], 0.115, i % 2 ? stone : milk, 0.08, 9);
  k.ball([0, 3.43, -0.02], [0.78, 0.91, 0.72], milk, 2);
  k.ball([0, 3.06, 0.12], [0.72, 0.68, 0.61], stone, 2);
  for (const s of [-1, 1]) {
    k.ball([s * 0.72, 3.08, 0.04], [0.17, 0.23, 0.145], stone, 1);
    k.ball([s * 0.31, 3.13, 0.53], [0.32, 0.22, 0.15], milk, 1);
    k.ball([s * 0.27, 3.33, 0.627], [0.169, 0.062, 0.06], shadow, 1);
    k.ball([s * 0.26, 3.325, 0.66], [0.115, 0.047, 0.045], stone, 1);
    k.bar([s * 0.056, 3.43, 0.702], [s * 0.52, 3.49, 0.47], 0.087, stone, 0.068, 8);
    k.ball([s * 0.122, 3.07, 0.738], [0.109, 0.087, 0.12], stone);
    for (let i = 0; i < 13; i++) {
      const a = i * 0.241;
      k.ball(
        [s * (0.68 + 0.043 * Math.sin(i * 2)), 3.16 + 0.51 * Math.cos(a), -0.19 + 0.38 * Math.sin(a)],
        [0.16, 0.19, 0.16],
        beard,
        1,
      );
    }
    for (let i = 0; i < 4; i++)
      k.bar(
        [s * 0.014, 2.926, 0.782 - i * 0.038],
        [s * (0.37 + i * 0.042), 2.72 + i * 0.013, 0.63 - i * 0.04],
        0.081,
        milk,
        0.066,
        8,
      );
  }
  k.ball([0, 3.24, 0.695], [0.133, 0.27, 0.15], milk, 1);
  k.ball([0, 3.08, 0.79], [0.155, 0.139, 0.159], milk, 1);
  k.ball([0, 2.54, 0.244], [0.615, 0.566, 0.512], beard, 2);
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.108;
    k.bar(
      [x, 2.8 + Math.abs(x) * 0.63, 0.65 - x * x],
      [x * 0.69, 2.1 + x * x * 1.4, 0.49],
      0.105,
      i % 2 ? stone : beard,
      0.072,
      8,
    );
    k.ball([x * 0.69, 2.12 + x * x * 1.4, 0.49], [0.099, 0.14, 0.123], stone, 1);
  }
  k.bar([-0.179, 2.774, 0.758], [0.179, 2.774, 0.758], 0.023, shadow);
  const group = k.finish();
  group.position.set(...plinth);
  group.rotation.y = 0.18;
  return group;
}

export function terrace() {
  const k = new Kit(),
    rng = seed(711);
  k.group.add(monument());
  k.cyl([0, -0.52, 0], 13.5, 1.03, stone, 12.85, 72);
  k.cyl([0, -1.03, 0], 12.9, 0.27, bronze, 12.6, 72, 1);
  k.cyl([0, -2.61, 0], 12.6, 2.95, "#694853", 7.5, 17);
  k.cyl([0, 0.002, 0], 6.9, 0.021, blue, 6.9, 96);
  for (const r of [2.77, 3.01, 5.69, 5.83, 6.53, 6.84, 10.79, 11, 13.3])
    k.ring([0, 0.021, 0], r, 0.032, ochre, flat);
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48,
      s = Math.sin(a),
      c = Math.cos(a);
    k.box([s * 6.16, 0.015, c * 6.16], [0.27, 0.016, 0.41], i % 2 ? jade : stone, [0, a + 0.66, 0]);
    if (i % 4 === 0) {
      k.box([s * 8.83, 0.01, c * 8.83], [0.024, 0.012, 3.79], "#bc915e", [0, a, 0]);
      k.box([s * 4.22, 0.02, c * 4.22], [0.018, 0.012, 2.13], jade, [0, a, 0]);
    }
  }
  for (const [i, [x, z]] of columns.entries()) {
    const h = i === 1 || i === 12 ? 3.7 : 7.6;
    k.cyl([x, h / 2, z], 0.41, h, milk, 0.54, 20);
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      k.bar(
        [x + 0.506 * Math.sin(a), 0.62, z + 0.506 * Math.cos(a)],
        [x + 0.385 * Math.sin(a), h - 0.6, z + 0.385 * Math.cos(a)],
        0.064,
        stone,
        0.05,
        7,
      );
    }
    for (const y of [0.14, 0.44, h - 0.51, h - 0.25])
      k.cyl([x, y, z], y === 0.14 ? 0.87 : 0.65, 0.21, stone, 0.72, 16);
    k.cyl([x, h - 0.67, z], 0.5, 0.1, ochre, 0.5, 20, 1);
    k.box([x, h, z], [1.49, 0.3, 1.49], milk);
    if (h > 6 && i > 1 && i < 11) {
      const [a, b] = columns[i + 1];
      for (const [offset, height, color] of [
        [0.33, 0.5, stone],
        [0.65, 0.14, ochre],
        [0.87, 0.31, blue],
        [1.08, 0.11, milk],
      ] as const)
        k.box([(x + a) / 2, h + offset, (z + b) / 2], [4.32, height, 1.32], color, [
          0,
          -Math.atan2(b - z, a - x),
          0,
        ]);
    }
    if ([2, 4, 9, 11].includes(i)) {
      const side = Math.sign(x);
      k.box([x - side * 0.81, 5.34, z + 0.65], [1.37, 4.35, 0.07], blue);
      for (const dx of [-0.61, 0.61])
        k.box([x - side * 0.81 + dx, 5.34, z + 0.699], [0.035, 4.26, 0.023], ochre);
      k.ring([x - side * 0.81, 5.41, z + 0.728], 0.43, 0.061, ochre);
      k.ball([x - side * 0.81, 5.41, z + 0.736], [0.172, 0.31, 0.06], ochre);
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-5, 1.9, 6.8]) {
      const x = side * (z > 6 ? 8.1 : 9);
      k.cyl([x, 0.42, z], 0.6, 0.9, bronze, 0.42, 12);
      k.cyl([x, 0.9, z], 0.69, 0.13, ochre, 0.68, 12);
      k.ball([x, 2.53, z], [0.85, 1.89, 0.83], "#196467", 1);
      k.ball([x, 3.6, z], [0.57, 1.54, 0.62], "#378579", 1);
    }
    for (const z of [-4, 3.2]) {
      const x = side * 5.87;
      k.cyl([x, 0.69, z], 0.14, 1.35, bronze, 0.33, 12);
      k.cyl([x, 1.48, z], 0.49, 0.34, ochre, 0.21, 12, 1);
      k.ball([x, 1.98, z], [0.255, 0.57, 0.239], "#ffd07c", 1, 2);
      halo(k.group, [x, 1.94, z], 2.96, 3.6, "#ff883d", 0.86);
    }
  }
  const [x, , z] = dais;
  k.cyl([x, 0.21, z], 1.39, 0.4, blue, 1.55, 36);
  for (const r of [1.32, 1.14, 0.91]) k.ring([x, 0.43, z], r, 0.036, r === 1.14 ? "#80fff0" : ochre, flat, 2);
  for (let i = 0; i < 54; i++) {
    const a = i * 2.39,
      r = 34 + 31 * rng(),
      size = 3 + rng() * 9;
    k.ball(
      [Math.sin(a) * r, -6 - rng() * 3, Math.cos(a) * r],
      [size * 1.62, size * 0.93, size],
      "#8c7391",
      0,
    );
  }
  k.cyl([0, -5, 0], 94, 0.25, "#658f9e", 94, 72);
  return k.finish();
}
