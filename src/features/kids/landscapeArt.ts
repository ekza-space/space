import { doors, spawn } from "./session";
import { seed } from "../academy/kit";
import { Paint, mix, tau, type Point } from "../mushroom-forest/paint";

const { sin, cos, hypot } = Math;
const sky = 0xfffcde;
const berry = 0xff485c;
const mango = 0xffbc2c;
const lilac = 0xa284fa;
const cream = 0xfffce5;
const shore = 12.5;

function glade(b: Paint) {
  // A single painted surface, everywhere at y=0 under the player and paths.
  b.shape(
    [
      [0, -1.6, 0, 14.8, 0x43cbb7],
      [0, -0.77, 0, 14.5, 0xffbd66],
      [0, -0.35, 0, 13.3, 0xffefac],
      [0, -0.24, 0, 12.74, 0x94bb4c],
      [0, 0, 0, shore, 0x8cdf58],
    ],
    96,
    { light: 0 }
  );
  for (let i = 1; i <= 25; ++i) {
    const radius = shore - i * 0.5;
    for (let j = 0; j < 96; ++j) {
      const t = (j * tau) / 96,
        x = radius * cos(t),
        z = radius * sin(t);
      const pulse = sin(x * 1.15 + z * 0.7) * cos(z * 0.98 - x * 0.45);
      const band = 0.54 + 0.23 * pulse + 0.23 * cos(z * 0.57 + x * 0.37);
      const tone = mix(0x5bc45e, 0xc5e95c, band);
      const shade = Math.min(1, Math.max(0, (radius - 9.2 - 0.46 * sin(t * 19)) / 2.3));
      const id = b.dot(x, 0, z, mix(tone, 0x228961, shade * 0.74));
      const next = j === 95 ? id - 95 : id + 1;
      b.quad(id - 96, id, next, next - 96);
    }
  }
}

function daisy(b: Paint, x: number, z: number, h: number, petals: number, phase: number) {
  // A slanted rosette faces the skyline and remains readable from above.
  const size = h * 0.46;
  b.pole([x, -0.01, z], [x, h, z], 0.018, 0.013, 0x2d9163, 4);
  const mid = b.dot(x, h, z, 0xffed94, 0.36);
  for (let i = 0; i < 5; i++) {
    const angle = (i * tau) / 5 + phase;
    let previous = mid;
    for (let j = 0; j <= 5; j++) {
      const u = (j - 2.5) * 0.234,
        a = angle + u;
      const r = size * (1 - 1.75 * u * u);
      const id = b.dot(
        x + cos(a) * r,
        h + sin(a) * r * 0.8,
        z - sin(a) * r * 0.6,
        mix(petals, cream, 0.16 + 0.14 * sin(a)),
        0.36
      );
      if (j) b.indices.push(mid, previous, id);
      previous = id;
    }
  }
  b.blob(x, h + 0.01, z + 0.01, size * 0.39, size * 0.38, size * 0.32, 0xee7e34, 0xffe737, 5, 0, 0.45);
}

function meadow(b: Paint) {
  const rand = seed(753);
  // Footpaths run from the centre along each of these spokes.
  const paths = [...Object.values(doors), [spawn[0], spawn[2]]];
  for (let i = 0; i < 475; ++i) {
    const t = rand() * tau,
      r = Math.sqrt(18 + rand() * 105);
    const x = r * cos(t),
      z = r * sin(t);
    if (
      paths.some(([dx, dz]) => {
        const s = Math.min(1, Math.max(0, (x * dx + z * dz) / (dx * dx + dz * dz)));
        return hypot(x - dx * s, z - dz * s) < (dx === 0 ? 1.5 : 1.17) || hypot(x - dx, z - dz) < 2.42;
      })
    )
      continue;
    if (i % 5 === 0) {
      const tint = [cream, 0xff885e, berry, 0xffea62, 0xffffff][Math.floor(rand() * 5)];
      for (let f = 0; f < 3; f++) {
        const a = t + 2.1 * f;
        daisy(b, x + 0.19 * cos(a), z + 0.19 * sin(a), 0.19 + 0.18 * rand(), tint, a);
      }
    }
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6,
        dx = cos(a),
        dz = sin(a);
      const stem = 0.06 + 0.15 * rand();
      const p = b.dot(x + 0.14 * dx, 0.002, z + 0.14 * dz, 0x329d5e);
      b.dot(x + 0.14 * dx - 0.063 * dz, 0.002, z + 0.14 * dz + 0.063 * dx, 0x48b558);
      b.dot(x + 0.22 * dx, stem, z + 0.22 * dz, 0xe9f773, 0.5);
      b.indices.push(p, p + 1, p + 2);
    }
  }
}

function palm(b: Paint, x: number, z: number, scale: number, tilt: number) {
  const axis = (h: number): Point => [
    x + cos(tilt) * scale * h * h * 0.045,
    h * scale,
    z + sin(tilt) * scale * h * h * 0.045,
  ];
  for (let i = 0; i < 11; i++) {
    const radius = scale * (0.32 - 0.013 * i);
    b.pole(axis(i * 0.43), axis((i + 1) * 0.43), radius, radius * 0.9, i % 2 ? 0xb9623c : 0xe18442, 8);
  }
  const [cx, cy, cz] = axis(4.65);
  // Fold each leaf around a curved central rib. Cut two small nicks in each side.
  for (let leaf = 0; leaf < 10; leaf++) {
    const a = tilt + 2.4 * leaf,
      dx = cos(a),
      dz = sin(a);
    const high = leaf > 5;
    const length = scale * (high ? 1.88 : 2.57);
    for (let i = 0; i <= 10; ++i) {
      const t = i / 10;
      const w = Math.pow(sin(Math.PI * t), 0.64) * scale * 0.58;
      const h = cy + length * (1.45 * t + (high ? 0.6 : 0) * t - 1.89 * t * t);
      const sx = cx + length * dx * t,
        sz = cz + length * dz * t;
      const edge = high ? 0x48b74d : 0x008d67;
      const mid = b.dot(sx, h, sz, mix(high ? 0xe0f751 : 0x99ec53, edge, t * 0.45), t);
      for (const sign of [-1, 1]) {
        const half = w * ((i + sign) % 4 === 0 ? 0.52 : 1);
        b.dot(sx + half * dz * sign, h - w * 0.57, sz - half * dx * sign, edge, t);
      }
      if (i) {
        b.quad(mid - 3, mid - 2, mid + 1, mid);
        b.quad(mid - 3, mid, mid + 2, mid - 1);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const t = tilt + (i * tau) / 3;
    b.blob(
      cx + scale * 0.32 * cos(t),
      cy - scale * 0.22,
      cz + scale * 0.32 * sin(t),
      scale * 0.32,
      scale * 0.39,
      scale * 0.32,
      0x9b4432,
      0xfaae41,
      8,
      0
    );
  }
}

function citrus(b: Paint, x: number, z: number, scale: number) {
  b.pole([x, 0, z], [x, 3 * scale, z], 0.31 * scale, 0.21 * scale, 0x975236, 9);
  for (let i = 0; i < 4; i++) {
    const t = (i * tau) / 3 + x;
    const top = i === 3;
    const dx = x + (top ? 0 : 0.85 * cos(t) * scale);
    const dz = z + (top ? 0 : 0.85 * sin(t) * scale);
    const y = (top ? 3.45 : 2.55) * scale;
    b.blob(
      dx,
      y,
      dz,
      1.26 * scale,
      1.31 * scale,
      1.22 * scale,
      top ? 0x348e55 : 0x087560,
      top ? 0xe2ef50 : 0x96dc33,
      12,
      0.035
    );
    for (const a of [t - 0.56, t + 0.45]) {
      b.blob(
        dx + cos(a) * 1.21 * scale,
        y + sin(a) * 0.22,
        dz + sin(a) * 1.21 * scale,
        0.21 * scale,
        0.23 * scale,
        0.21 * scale,
        0xec4639,
        0xffdf35,
        7,
        0.01
      );
    }
  }
}

function orchard(b: Paint) {
  const rand = seed(86);
  for (let i = 0; i < 79; ++i) {
    const t = (i * tau) / 79,
      r = 11.6 + rand() * 0.66;
    const x = r * cos(t),
      z = r * sin(t);
    const rock = i % 5 === 1;
    const h = 0.46 + rand() * 0.66;
    b.blob(
      x,
      h * 0.13,
      z,
      0.96,
      h,
      0.92,
      rock ? 0x80779e : 0x097457,
      rock ? 0xffdcc0 : i % 3 ? 0xc8ee46 : 0x4aca82,
      9,
      0.06
    );
    if (i % 9 === 0) {
      const a = x * 0.93,
        c = z * 0.93,
        scale = 0.42 + rand() * 0.47;
      b.blob(a, 0.34 * scale, c, 0.24 * scale, 0.5 * scale, 0.22 * scale, 0xffb363, 0xfff8de, 7, 0);
      b.blob(a, 0.89 * scale, c, 0.67 * scale, 0.47 * scale, 0.68 * scale, 0xcd3d56, 0xff7668, 11, 0);
      for (let j = 0; j < 6; j++) {
        const t = (j * tau) / 6;
        b.blob(
          a + 0.48 * scale * cos(t),
          1.09 * scale,
          c + 0.48 * scale * sin(t),
          0.1 * scale,
          0.09 * scale,
          0.1 * scale,
          cream,
          cream,
          6,
          0
        );
      }
    }
  }
  for (const [x, z, s] of [
    [-10.9, -4.2, 1.22],
    [-7.3, -9.6, 0.89],
    [0.2, -11.8, 0.89],
    [9.4, -7.7, 1.23],
    [11.3, 2.1, 1.11],
    [6.8, 9.7, 1.05],
    [-9.5, 7.3, 0.96],
  ])
    palm(b, x, z, s, Math.atan2(z, x) + 0.84);
  for (const [x, z, s] of [
    [-10.8, 1.2, 0.9],
    [-5.7, 10.5, 1.05],
    [-5.3, -10.4, 0.84],
    [6.8, -9.58, 1.17],
    [11.3, -3.3, 0.82],
    [8.65, 7.8, 1.11],
  ])
    citrus(b, x, z, s);
}

function horizon(b: Paint) {
  const rand = seed(486);
  for (let i = 0; i < 18; i++) {
    const t = (i * tau) / 18 + 0.17;
    const r = i % 2 === 0 ? 56 : 33;
    const x = cos(t) * r,
      z = sin(t) * r;
    const d = 4 + rand() * 5,
      h = rand() * 4.65 + (r > 40 ? 5 : 1.95);
    b.blob(x, -1.7, z, d, 1.62, d, 0xe29b63, 0xffefa4, 16, 0.036);
    b.blob(x, -1, z, d * 0.89, h, d * 0.77, 0x18a68e, 0x88d875, 14, 0.06);
    b.blob(x + d * 0.48, -1, z + d * 0.28, d * 0.49, h * 0.65, d * 0.51, 0x178e86, 0xc7e56c, 11, 0.05);
    const dx = cos(t + 0.2) * 59,
      dz = sin(t + 0.2) * 59,
      y = 8 + rand() * 17;
    for (let j = -2; j < 3; ++j) {
      const w = 3.2 + rand() * 1.8;
      const h = w * (1.18 - Math.abs(j) * 0.37);
      b.blob(dx + j * 2.8 * sin(t), y + h * 0.58, dz - j * 2.8 * cos(t), w, h, w, 0xecfdff, sky, 11, 0.015);
    }
  }
}

export function paintIsland() {
  const land = new Paint();
  glade(land);
  meadow(land);
  orchard(land);
  horizon(land);
  return land.geometry();
}

export function paintBalloon() {
  const b = new Paint();
  const colors = [berry, cream, mango, cream, 0x0dd4cb, cream, lilac, cream];
  const base: [number, number][] = [
    [0.38, -2.14],
    [0.42, -1.89],
    [0.92, -1.39],
    [1.38, -0.7],
    [1.52, 0],
    [1.44, 0.58],
    [1.12, 1.14],
    [0.56, 1.46],
    [0, 1.56],
  ];
  for (let i = 0; i < 16; i++) {
    const c = colors[i % 8];
    for (const [row, [radius, y]] of base.entries()) {
      for (let j = 0; j < 4; j++) {
        const t = (tau * (i + j / 3)) / 16;
        const r = radius * (j === 1 || j === 2 ? 1.04 : 1);
        const shade = (j === 0 || j === 3 ? 0.13 : 0) + (1.56 - y) * 0.09;
        const k = b.dot(r * cos(t), y, r * sin(t), mix(c, 0x6a284d, shade));
        if (j && row) b.quad(k - 5, k - 1, k, k - 4);
      }
    }
    if (i % 4 === 0) {
      const a = (tau * i) / 16;
      b.pole(
        [0.36 * cos(a), -2.1, 0.36 * sin(a)],
        [0.4 * cos(a), -2.85, 0.4 * sin(a)],
        0.023,
        0.024,
        0x67414a,
        5
      );
    }
  }
  b.shape(
    [
      [0, -3.37, 0, 0, 0x854135],
      [0, -3.35, 0, 0.36, 0xad5a3b],
      [0, -2.91, 0, 0.43, 0xffb64c],
      [0, -2.89, 0, 0.48, berry],
      [0, -2.77, 0, 0.48, berry],
      [0, -2.77, 0, 0, 0xffdb65],
    ],
    8
  );
  return b.geometry();
}
