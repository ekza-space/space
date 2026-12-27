import * as T from "three";
import { Kit, seed, halo, type XYZ } from "../academy/kit";
import { topology } from "./kepos/topology";
import { growCrown } from "./kepos/crown";
import type { TreeDocument } from "./kepos/document.mjs";
import type { Spline } from "./kepos/visualizers";

// One double-sided buffer per canopy. Diamond-shaped leaf blades turn
// independently around the twig, catching the warmer light at the top.
export class Foliage {
  private positions: number[] = [];
  private colors: number[] = [];
  private palette: T.Color[];
  constructor(
    private r: () => number,
    colors: string[],
  ) {
    this.palette = colors.map((c) => new T.Color(c));
  }
  tuft([x, y, z]: XYZ, w: number, h: number, n: number, size: number) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2,
        rad = Math.sqrt(r()),
        u = w * rad * Math.cos(a),
        v = w * rad * Math.sin(a);
      const lift = r() * 1.5 - 0.46 - rad * 0.56,
        px = x + u,
        py = y + h * lift,
        pz = z + v;
      const angle = r() * 6.28,
        len = size * (0.52 + r() * 0.84),
        dx = len * Math.cos(angle),
        dz = len * Math.sin(angle);
      const dy = len * (r() - 0.53) * 1.48;
      const color = this.palette[Math.floor(r() * this.palette.length)];
      const light = 0.84 + lift * 0.43;
      for (const [t, b] of [
        [-1, 0],
        [0, 0.49],
        [1, 0],
        [1, 0],
        [0, -0.49],
        [-1, 0],
      ]) {
        this.positions.push(
          px + t * dx - b * dz,
          py + dy * t + Math.abs(b) * len * 0.47,
          pz + t * dz + b * dx,
        );
        this.colors.push(color.r * light, color.g * light, color.b * light);
      }
    }
  }
  finish() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return new T.Mesh(
      g,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.95 }),
    );
  }
}

const bark = "#533421",
  gold = ["#e9ad49", "#cb6527", "#f2c563", "#de8137", "#f1a83c", "#ae4d21"];
export function conversationTree(doc?: TreeDocument, small = false) {
  const k = new Kit(),
    r = seed(3533),
    leaves = new Foliage(r, !doc && small ? ["#879342", "#6d7f32", "#a5aa4a", "#bd963b"] : gold);
  const count = doc?.turns.length ?? 0;
  const { nodes } = topology(doc ?? { turns: [{ id: "seed", branch: "root" }], branches: [] });
  const shoots = growCrown(nodes);
  const maxY = Math.max(...[...shoots.values()].map((g) => g.leaf[1]));
  const height = 2.28 + 3.46 * (1 - Math.exp(-count * 0.215));
  const markers: { id: string; pos: XYZ }[] = [];
  const toWorld = ([x, y, z]: XYZ): XYZ => [
    x * 0.88 + 0.21 * Math.sin(y * 1.3),
    (y / maxY) * height,
    z * 0.86,
  ];
  function stem(points: Spline, base: number, end: number) {
    const curve = new T.CubicBezierCurve3(
      ...(points.map((p) => new T.Vector3(...toWorld(p))) as [T.Vector3, T.Vector3, T.Vector3, T.Vector3]),
    );
    const steps = nodes.size > 70 ? 3 : 6;
    let a = curve.v0.toArray();
    for (let j = 1; j <= steps; j++) {
      const b = curve.getPoint(j / steps).toArray();
      k.bar(
        a,
        b,
        T.MathUtils.lerp(base, end, (j - 1) / steps) * 1.04,
        bark,
        T.MathUtils.lerp(base, end, j / steps),
        8,
        1,
      );
      a = b;
    }
  }
  for (const [id, g] of shoots) {
    const node = nodes.get(id)!;
    const thickness = (y: number) =>
      0.029 + (0.118 + Math.min(14, count) * 0.005) * Math.max(0, 1 - y / maxY);
    stem(g.stem, thickness(g.stem[0][1]), thickness(g.stem[3][1]));
    if (g.twig) stem(g.twig, 0.052, 0.026);
    const [x, y, z] = toWorld(g.leaf);
    const reach =
      nodes.size < 2 ? 1.54 : nodes.size < 7 ? 1.05 : Math.max(0.35, 1.35 / Math.pow(nodes.size, 0.22));
    // Fan out lateral shoots around each conversation node. Buds remain
    // selectable below the foliage even when looking from the path.
    const fans = nodes.size < 3 ? 10 : nodes.size < 10 ? 6 : nodes.size < 50 ? 4 : 2;
    for (let j = 0; j < fans; j++) {
      const a = 2.4 * j + node.depth * 1.4 + node.lane * 2.7;
      const dx = Math.cos(a) * reach,
        dz = Math.sin(a) * reach;
      const start: XYZ = [x, y, z];
      const mid: XYZ = [x + dx * 0.53, y + reach * (r() * 0.4 + 0.04), z + dz * 0.53];
      const tip: XYZ = [x + dx * (0.67 + 0.4 * r()), mid[1] + reach * (0.14 + r() * 0.34), z + dz * 0.9];
      k.bar(start, mid, 0.036, bark, 0.022, 6);
      k.bar(mid, tip, 0.023, bark, 0.009, 5);
      leaves.tuft(
        tip,
        reach * 0.63,
        0.53 * reach,
        Math.max(16, Math.floor((small ? 1000 : 3300) / (nodes.size * fans))),
        0.074 + reach * 0.056,
      );
    }
    for (let i = 0; i < node.ideaCount; i++) {
      const a = i * 2.4 + node.lane,
        tip: XYZ = [x + 0.5 * Math.sin(a), y + 0.38, z + 0.5 * Math.cos(a)];
      k.bar([x, y, z], tip, 0.027, bark, 0.008, 6);
      leaves.tuft(tip, 0.3, 0.28, 32, 0.077);
    }
    const pos: XYZ = [x, y - 0.08, z + 0.115];
    if (!node.empty && doc) markers.push({ id, pos });
    k.ball(pos, [0.091, 0.119, 0.091], "#ffeda1", 1, 2);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785;
    k.bar([0, 0.31, 0], [0.64 * Math.cos(a), 0.04, 0.64 * Math.sin(a)], 0.098, bark, 0.01, 6);
  }
  k.group.add(leaves.finish());
  const model = k.finish();
  return { model, markers, height };
}

export function lantern(k: Kit, x: number, z: number) {
  k.cyl([x, 0.07, z], 0.31, 0.14, "#615f51", 0.366, 8);
  k.cyl([x, 0.361, z], 0.104, 0.48, "#626254", 0.163, 8);
  k.box([x, 0.66, z], [0.52, 0.11, 0.52], "#534d42");
  k.box([x, 0.883, z], [0.318, 0.35, 0.318], "#ffdc95", undefined, 2);
  for (const u of [-0.173, 0.173])
    for (const v of [-0.173, 0.173]) k.box([x + u, 0.87, z + v], [0.046, 0.39, 0.046], "#473729");
  k.cyl([x, 1.15, z], 0.158, 0.23, "#494941", 0.495, 4, 0, [0, Math.PI / 4, 0]);
  k.ball([x, 1.34, z], [0.087, 0.119, 0.087], "#565343", 1);
  halo(k.group, [x, 0.87, z + 0.21], 1.68, 1.6, "#ffab3d", 0.58);
  halo(k.group, [x, 0.021, z], 1.68, 1.16, "#1b140b", 0.73, true);
}
