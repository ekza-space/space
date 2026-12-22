import { mix, Paint, tau, type Point } from "./paint";
import { patches } from "./session";
import { bridgeHalf, bridgeWidth, deck, edge, ground, randomStream, riverZ, shore, smooth, trail } from "./valley";
import type { Tree } from "./trees";

export function terrain(trees: Tree[]) {
  const b = new Paint();
  const side = 2 * edge + 1;
  const shadows = new Float32Array(side * side);
  // Bake the canopy shade and contact shadows into the walkable mesh.
  function shade(x: number, z: number, r: number, amount: number) {
    for (let j = Math.floor(z - r); j <= z + r; j++)
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        if (Math.abs(i) > edge || Math.abs(j) > edge) continue;
        const id = (j + edge) * side + i + edge;
        const f = Math.max(0, 1 - ((i - x) ** 2 + (j - z) ** 2) / (r * r));
        shadows[id] = Math.max(shadows[id], amount * f * f);
      }
  }
  for (const t of trees) {
    shade(t.x, t.z, 3 * t.size, 0.97);
    shade(t.x - 2, t.z + 1, (t.species < 3 ? 8 : 5) * t.size, 0.68);
  }
  for (const p of patches) shade(p.x, p.z, 1.7, 0.66);
  const random = randomStream(311);
  for (let z = -edge; z <= edge; z++)
    for (let x = -edge; x <= edge; x++) {
      const y = ground(x, z),
        d = shore(x, z),
        path = trail(x, z);
      const sun =
        0.5 +
        0.19 * Math.sin(x * 0.51 + z * 0.29) +
        0.1 * Math.cos(x * 0.82 - z * 0.74) +
        0.2 * Math.sin(x * 0.11 + z * 0.19);
      let c = mix(0x278572, 0xd6e959, sun + random() * 0.16);
      c = mix(c, 0xc3ec64, 0.28 * (1 - smooth(1, 3, path)));
      c = mix(c, mix(0xd99768, 0xffdb8b, random() * 0.8), 1 - smooth(0.73, 2.1, path + random() * 0.46));
      c = mix(c, 0xffdd9e, 1 - smooth(0.3, 1.59, d + random() * 0.5));
      c = mix(0x1abad1, c, smooth(-1, 0.04, d));
      c = mix(c, 0x083951, shadows[b.positions.length / 3] * 0.9);
      const i = b.dot(x, y, z, c);
      if (x > -edge && z > -edge) b.quad(i - side - 1, i - 1, i, i - side);
    }
  return b.geometry();
}

export function creek(trees: Tree[]) {
  const b = new Paint();
  for (let z = -19; z < 38; z++)
    for (let x = -edge; x < 48; x++) {
      const depth = shore(x, z);
      if (depth > 2) continue;
      const n = b.positions.length / 3;
      for (const [i, j] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ]) {
        const bank = shore(x + i, z + j);
        let c = mix(0x177495, 0x47eed4, smooth(-8, 0, bank));
        // The canopy darkens the pool below it, the bridge shades the stream.
        let shadow = smooth(4, 1.8, Math.abs(x + i));
        for (const t of trees) {
          const dx = t.x - x - i,
            dz = t.z - z - j;
          if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;
          const r = (t.species < 3 ? 9 : 6) * t.size;
          shadow = Math.max(shadow, 1 - smooth(0, r * r, dx * dx + dz * dz));
        }
        c = mix(c, 0x043855, 0.85 * shadow);
        b.dot(x + i, 0, z + j, c, smooth(-1.4, 0.09, bank));
      }
      b.quad(n, n + 1, n + 2, n + 3);
    }
  return b.geometry();
}

export function bridge() {
  const b = new Paint();
  const lights: Point[] = [];
  for (let i = 0; i < 28; i++) {
    const z = riverZ - bridgeHalf + i * 0.5,
      w = bridgeWidth + 0.08 * Math.sin(i * 3.45);
    const c = [0xab5f43, 0xad583b, 0xcb784a, 0xc2744b][i % 4];
    const n = b.positions.length / 3;
    for (const dz of [0.006, 0.494]) {
      const h = deck(z + dz);
      b.dot(-w, h, z + dz, c);
      b.dot(w, h, z + dz, mix(c, 0xffdf84, 0.32));
      b.dot(w, h - 0.23, z + dz, 0x643043);
      b.dot(-w, h - 0.23, z + dz, 0x53263e);
    }
    for (let j = 0; j < 4; j++) b.quad(n + j, n + 4 + j, n + 4 + ((j + 1) % 4), n + ((j + 1) % 4));
    b.quad(n, n + 1, n + 2, n + 3);
    b.quad(n + 4, n + 5, n + 6, n + 7);
  }
  for (const s of [-1, 1]) {
    const x = s * (bridgeWidth - 0.17);
    for (let i = 0; i <= 4; i++) {
      const z = riverZ + (i - 2) * 3.5,
        y = deck(z);
      b.pole([x, -1, z], [x, y + 1.3, z], 0.21, 0.16, 0x672b3c, 8);
      b.pole([x, y + 1.19, z], [x, y + 1.37, z], 0.22, 0.22, 0xffb04a);
      if (i < 4) {
        for (const h of [-0.16, 0.57, 1.15]) {
          b.pole(
            [x, y + h, z],
            [x, deck(z + 3.5) + h, z + 3.5],
            h < 0 ? 0.26 : 0.085,
            h < 0 ? 0.26 : 0.085,
            h < 0 ? 0x482742 : 0xa44d36,
          );
        }
      }
      if (i % 2 === 0) {
        b.shape(
          [
            [x, y + 1.37, z, 0.21, 0xff7123],
            [x, y + 1.74, z, 0.36, 0xffef6f],
            [x, y + 2.08, z, 0.21, 0xfffbc1],
            [x, y + 2.12, z, 0.44, 0x524057],
            [x, y + 2.43, z, 0, 0x287470],
          ],
          8,
        );
        lights.push([x, y + 1.74, z]);
      }
    }
  }
  return { geometry: b.geometry(), lights };
}

export function garden() {
  const b = new Paint(),
    random = randomStream(1030);
  function leaf(
    x: number,
    y: number,
    z: number,
    a: number,
    h: number,
    w: number,
    len: number,
    c: number,
    base: number,
  ) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const n = b.dot(x, y, z, base);
    b.dot(x + dx * len * 0.37 - dz * w, y + h * 0.53, z + dz * len * 0.37 + dx * w, mix(base, c, 0.5), 0.24);
    b.dot(x + dx * len, y + h, z + dz * len, c, 0.9);
    b.dot(x + dx * len * 0.37 + dz * w, y + h * 0.62, z + dz * len * 0.37 - dx * w, c, 0.25);
    b.quad(n, n + 1, n + 2, n + 3);
  }
  function flower(x: number, y: number, z: number, h: number, c: number) {
    const n = b.dot(x - 0.026, y, z, 0x19825a);
    b.dot(x + 0.026, y, z, 0x19825a);
    b.dot(x, y + h, z, 0xffda57, 0.8);
    b.indices.push(n, n + 1, n + 2);
    const center = b.dot(x, y + h, z, 0xffe559, 0.77);
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10,
        r = i % 2 === 0 ? 0.105 : 0.226;
      b.dot(x + r * Math.cos(a), y + h + 0.07 + Math.sin(a) * r * 0.51, z + r * Math.sin(a), c, 0.8);
      b.indices.push(center, center + 1 + i, center + 1 + ((i + 1) % 10));
    }
  }
  function position() {
    return (random() - 0.5) * (random() < 0.55 ? 35 : 125);
  }
  for (let i = 0; i < 9300; i++) {
    const x = position(),
      z = position() + 8;
    const d = shore(x, z),
      path = trail(x, z);
    if (path < 1.24 || d < 0.14 || Math.abs(z) > 70 || (Math.abs(x) < 3 && Math.abs(z - riverZ) < 8)) continue;
    const y = ground(x, z) - 0.09;
    const f = random();
    if (f < 0.028 && path > 2.7 && patches.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > 5)) {
      const r = 0.28 + random() * 1.4;
      if (Math.abs(x) < 3 && z > 22) continue;
      b.blob(x, y, z, r, r * 0.54, r * 0.85, 0x384158, random() < 0.57 ? 0x81b957 : 0x9e9a92, 6, 0.28);
    } else if (f < 0.66) {
      const height = (0.21 + random() ** 3 * 0.67) * (d < 1.6 ? 1.65 : 1);
      const color = [0x91dd49, 0xc7ec56, 0x65c955, 0xffde58][i % 4];
      const large = f < 0.11;
      for (let j = 0; j < (large ? 8 : 4); j++) {
        const h = height * (0.64 + random() * 0.63);
        leaf(
          x,
          y,
          z,
          j * 2.4 + x,
          h,
          large ? 0.13 : 0.052,
          h * (large ? 1.4 : 0.6),
          color,
          large ? 0x075449 : 0x298c4b,
        );
      }
    } else if (f < 0.81) {
      const color = [0xff61a7, 0xfff9d4, 0xa590ff, 0xffc51a, 0xff966d][i % 5];
      for (let j = 0; j < 3; j++) {
        const u = x + random() - 0.5,
          v = z + random() - 0.5;
        flower(u, ground(u, v) - 0.03, v, 0.24 + random() * 0.4, color);
      }
    }
  }
  for (let i = 0; i < 370; i++) {
    const x = random() * 78 - 34,
      z = random() * 38 - 16;
    const d = shore(x, z);
    if (d > -0.5 || d < -3.6 || Math.abs(x) < 3.3) continue;
    const r = 0.19 + random() * 0.42;
    b.shape(
      [
        [x, 0.026, z, r, 0x218d73],
        [x, 0.056, z, 0, 0x96df67],
      ],
      9,
      { rough: 0.12, light: 0.2 },
    );
    if (i % 3 === 0) for (let k = 0; k < 8; k++) leaf(x, 0.064, z, k * 0.785, 0.27, 0.1, 0.31, 0xffedda, 0xff458e);
  }
  return b.geometry();
}
