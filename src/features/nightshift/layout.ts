// X east, Z south. Renderers and the simulation share the same metres and cover.
export type Point = { x: number; z: number };
export type XYZ = Point & { y: number };
export type Block = Point & {
  w: number;
  d: number;
  h: number;
  kind: "pier" | "container" | "crate" | "shed" | "terminal";
  color: number;
};
export const relay = { x: 0, z: -16 };
export const start = { x: 0, z: 19 };
export const limit = { x: 19, z: 23 };
export const nests: ReadonlyArray<readonly [number, number]> = [
  [0, 5.5],
  [-10, 4],
  [10, 1],
  [-6, -14],
  [5, -18],
] as const;
export const blocks: Block[] = [];
function block(kind: Block["kind"], x: number, z: number, w: number, d: number, h: number, color: number) {
  blocks.push({ kind, x, z, w, d, h, color });
}
for (const i of [-1, 1]) {
  block("pier", i * 19.45, 0, 0.9, 47, 1.12, 0x959084);
  block("pier", 0, i * 23.45, 38, 0.9, 1.12, 0x959084);
}
const teal = 0x286273,
  red = 0xac4932,
  sand = 0xb89768,
  navy = 0x324958;
block("shed", 16, 6, 6, 28, 9, 0x85969d);
block("shed", -14, -18, 10, 10, 8, 0x858788);
block("container", -6.4, 11, 3.15, 10, 6.4, teal);
block("container", 7.1, 9, 9.4, 3.15, 3.2, red);
block("container", -13, 1, 9, 3.15, 3.2, red);
block("container", 0.4, -1, 7.5, 3.15, 3.2, navy);
block("container", -8, -6, 3.15, 9, 3.2, sand);
block("container", 8, -8, 3.15, 10, 6.4, teal);
block("container", 14, -18, 8, 3.15, 3.2, red);
block("container", -3, -21, 10, 3.15, 3.2, sand);
for (const [x, z, w, d, h] of [
  [-2.85, 12, 3.3, 1.8, 1.4],
  [8, 14.5, 2, 2, 1.45],
  [-14, 14, 4, 2, 2],
  [-12, 8, 2, 2, 1.4],
  [-3, 4, 2, 1.7, 1.4],
  [5, 1.7, 2.25, 2.25, 1.65],
  [11, -2.9, 2, 3, 1.4],
  [-13, -8, 2.4, 3, 1.6],
  [1, -9, 3, 1.8, 1.3],
  [-4, -14, 1.8, 2, 1.5],
  [4.8, -15, 1.65, 2, 2.25],
  [14, -11, 2.6, 2.8, 1.5],
])
  block("crate", x, z, w, d, h, 0x61635a);
block("terminal", 0, -18.25, 1.3, 1, 2.6, 0x40505b);
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export function blocked(x: number, z: number, r: number, y = 0) {
  if (Math.abs(x) > limit.x - r || Math.abs(z) > limit.z - r) return true;
  return blocks.some(
    (b) => b.h > y && Math.abs(b.x - x) < b.w * 0.5 + r && Math.abs(b.z - z) < b.d * 0.5 + r,
  );
}

// Ray vs axis-aligned cover. Return distance along a unit direction.
export function strike(o: XYZ, v: XYZ, x: number, y: number, z: number, w: number, h: number, d: number) {
  const ix = 1 / (v.x || 1e-9),
    iy = 1 / (v.y || 1e-9),
    iz = 1 / (v.z || 1e-9);
  const a = (x - o.x - w * 0.5) * ix,
    b = (x - o.x + w * 0.5) * ix;
  const c = (y - o.y - h * 0.5) * iy,
    e = (y - o.y + h * 0.5) * iy;
  const f = (z - o.z - d * 0.5) * iz,
    g = (z - o.z + d * 0.5) * iz;
  const t = Math.max(0, Math.min(a, b), Math.min(c, e), Math.min(f, g));
  return t <= Math.min(Math.max(a, b), Math.max(c, e), Math.max(f, g)) ? t : Infinity;
}
export function freePath(o: XYZ, v: XYZ) {
  let distance = v.y < 0 ? -o.y / v.y : 100;
  for (const b of blocks) distance = Math.min(distance, strike(o, v, b.x, b.h * 0.5, b.z, b.w, b.h, b.d));
  return distance;
}
export function visible(a: XYZ, b: XYZ) {
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  if (len < 0.001) return true;
  return freePath(a, { x: (b.x - a.x) / len, y: (b.y - a.y) / len, z: (b.z - a.z) / len }) >= len - 0.01;
}

const columns = 39,
  rows = 47;
const gridIndex = ({ x, z }: Point) => (Math.round(z) + 23) * columns + Math.round(x) + 19;
const point = (i: number) => ({ x: (i % columns) - 19, z: Math.floor(i / columns) - 23 });
const free = Array.from({ length: columns * rows }, (_, i) => {
  const p = point(i);
  return !blocked(p.x, p.z, 0.42);
});
const offsets = [1, -1, columns, -columns];

// A single flood from the player's cell gives all sentries a route around cargo.
export class Routes {
  private parent = new Int16Array(free.length);
  private queue = new Int16Array(free.length);
  private last = -1;
  update(player: Point) {
    let root = gridIndex(player);
    if (!free[root]) root = offsets.map((d) => root + d).find((i) => free[i]) ?? -1;
    if (root === this.last || root < 0) return;
    this.last = root;
    this.parent.fill(-1);
    this.queue[0] = this.parent[root] = root;
    let n = 1;
    for (let i = 0; i < n; i++) {
      const curr = this.queue[i];
      for (const step of offsets) {
        const next = curr + step;
        if (free[next] && this.parent[next] === -1) {
          this.parent[next] = curr;
          this.queue[n++] = next;
        }
      }
    }
  }
  next(p: Point) {
    const cell = gridIndex(p);
    const from = free[cell] ? cell : offsets.map((d) => cell + d).find((i) => free[i]);
    if (from === undefined || this.parent[from] < 0) return p;
    return point(this.parent[from]);
  }
}
