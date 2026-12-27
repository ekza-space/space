import * as T from "three";
import { Kit, type XYZ } from "../kit";

// Model space is in centimetres, +Z faces the room. Build the costume and
// portrait from cross sections so the silhouette holds up from the side.
type Section = [height: number, halfWidth: number, depth: number, centerZ?: number, centerX?: number];

export function shape(k: Kit, color: string, rows: Section[], sides = 16) {
  const pos: number[] = [];
  const index: number[] = [];
  for (const [i, [y, w, d, z = 0, x = 0]] of rows.entries()) {
    for (let j = 0; j < sides; j++) {
      const a = (j * 2 * Math.PI) / sides;
      pos.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
      if (i) {
        const p = (i - 1) * sides + j,
          q = (i - 1) * sides + ((j + 1) % sides);
        index.push(p, q, p + sides, q, q + sides, p + sides);
      }
    }
  }
  const last = (rows.length - 1) * sides;
  for (let i = 1; i < sides - 1; i++) index.push(0, i + 1, i, last, last + i, last + i + 1);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  k.add(g, color, [0, 0, 0]);
}

// Front-facing fabric panels, folds and small facial planes.
export function panel(k: Kit, color: string, ...pts: XYZ[]) {
  const pos: number[] = [];
  for (let i = 2; i < pts.length; i++) {
    const [a, b, c] = [pts[0], pts[i - 1], pts[i]];
    const sign = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (sign > 0) pos.push(...a, ...b, ...c);
    else pos.push(...a, ...c, ...b);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  k.add(g, color, [0, 0, 0]);
}

export function line(k: Kit, color: string, r: number, ...pts: XYZ[]) {
  const path = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
  k.add(new T.TubeGeometry(path, pts.length * 3, r, 6, false), color, [0, 0, 0]);
}

export const skin = "#d99c78",
  blush = "#bf7858",
  ink = "#322125",
  gold = "#dbb675",
  fabric = "#214241",
  facing = "#37615a",
  ivory = "#fff0d6",
  shoe = "#442427";
