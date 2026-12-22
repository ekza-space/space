import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from "three";
import type { Vector3Tuple } from "../../engine/types";

export type Point = Vector3Tuple;
export const tau = Math.PI * 2;
const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

export function mix(a: number, b: number, t: number) {
  const s = 1 - t;
  return (
    (byte((a >> 16) * s + (b >> 16) * t) << 16) |
    (byte(((a >> 8) & 255) * s + ((b >> 8) & 255) * t) << 8) |
    byte((a & 255) * s + (b & 255) * t)
  );
}

// Painted in display space. Share indexed vertices within a ring and
// batch the small shapes, keeping even the flower fields to one draw.
export class Paint {
  positions: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  dot(x: number, y: number, z: number, rgb: number, sway = 0) {
    this.positions.push(x, y, z);
    this.colors.push(rgb >> 16, (rgb >> 8) & 255, rgb & 255, byte(255 * sway));
    return this.positions.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d);
  }

  // Connect tapered horizontal rings. Successive offsets allow a bent
  // trunk, mushroom cap or faceted crown to be drawn with the same brush.
  shape(
    rows: [number, number, number, number, number][],
    n: number,
    { depth = 1, rough = 0, phase = 0, wind = 0, light = 0.22 } = {},
  ) {
    const start = this.positions.length / 3;
    for (let i = 0; i < rows.length; ++i) {
      const [x, y, z, r, c] = rows[i];
      for (let j = 0; j < n; ++j) {
        const a = phase + (tau * j) / n;
        const w = Math.sin(j * 83.7 + phase * 17 + i * 0.78);
        const radius = r * (1 + rough * w);
        const brightness = (0.63 * Math.sin(a + 0.8) + 0.37 * w) * light;
        const k = this.dot(
          x + Math.cos(a) * radius,
          y + w * r * rough * 0.45,
          z + Math.sin(a) * radius * depth,
          mix(c, brightness > 0 ? 0xffef9c : 0x092947, Math.abs(brightness)),
          (wind * i) / (rows.length - 1),
        );
        if (i > 0) {
          const next = start + i * n + ((j + 1) % n);
          this.quad(k - n, k, next, next - n);
        }
      }
    }
  }

  blob(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    low: number,
    high: number,
    n = 7,
    rough = 0.14,
    wind = 0,
  ) {
    this.shape(
      [
        [x, y - h, z, 0, low],
        [x, y - h * 0.45, z, 0.86 * w, low],
        [x, y + h * 0.25, z, w, mix(low, high, 0.64)],
        [x, y + h * 0.78, z, 0.63 * w, high],
        [x, y + h, z, 0, high],
      ],
      n,
      { depth: d / w, rough, phase: x + z, wind },
    );
  }

  // Struts use a local cross section, including near-horizontal rails.
  pole(a: Point, b: Point, r: number, end: number, color: number, n = 6) {
    let dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const length = Math.hypot(dx, dy, dz);
    dx /= length;
    dy /= length;
    dz /= length;
    const flat = Math.hypot(dx, dz);
    const ux = flat ? dz / flat : 1,
      uz = flat ? -dx / flat : 0;
    const base = this.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const u = Math.cos((i * tau) / n),
        v = Math.sin((i * tau) / n);
      const x = u * ux + v * dy * uz,
        y = v * (dz * ux - dx * uz),
        z = u * uz - v * dy * ux;
      const tone = mix(color, 0xffdc90, 0.13 + 0.22 * y + 0.1 * x);
      this.dot(a[0] + x * r, a[1] + y * r, a[2] + z * r, tone);
      this.dot(b[0] + x * end, b[1] + y * end, b[2] + z * end, tone);
      const j = base + 2 * i,
        k = base + 2 * ((i + 1) % n);
      this.quad(j, k, k + 1, j + 1);
      if (i > 0 && i < n - 1) this.indices.push(base + 1, j + 1, k + 1, base, k, j);
    }
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    g.setAttribute("paint", new Uint8BufferAttribute(this.colors, 4, true));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
}
