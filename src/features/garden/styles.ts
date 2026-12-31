import * as T from "three";
import { Kit, type XYZ } from "../academy/kit";
import { landscape } from "./landscape";
import { conversationTree } from "./botany";
import type { TreeDocument } from "./kepos/document.mjs";
import { growCrown } from "./kepos/crown";
import { structure, treeHeight } from "./structure";
import type { Spline } from "./kepos/visualizers";

function wireGround(plots: XYZ[], radius: number) {
  const k = new Kit();
  const floor = new T.Mesh(new T.CircleGeometry(radius, 128), new T.MeshBasicMaterial({ color: "#101a20" }));
  floor.rotation.x = -Math.PI / 2;
  k.group.add(floor);
  const grid = new T.GridHelper(radius * 2, radius * 2, "#467078", "#25383f");
  grid.position.y = 0.008;
  k.group.add(grid);
  const flat: XYZ = [-Math.PI / 2, 0, 0];
  for (const [x, , z] of plots) {
    k.ring([x, 0.024, z], 1.53, 0.022, "#84cdbb", flat);
    k.ring([x, 0.024, z], 1.35, 0.009, "#557a7c", flat);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      k.bar(
        [x + 1.53 * Math.cos(a), 0.024, z + 1.53 * Math.sin(a)],
        [x + 1.64 * Math.cos(a), 0.024, z + 1.64 * Math.sin(a)],
        0.011,
        "#85b9ac",
        0.011,
        4,
      );
    }
  }
  k.ring([0, 0.035, 0], radius - 0.3, 0.045, "#75baa9", flat);
  return k.finish();
}

function wireTree(doc?: TreeDocument, small = false, count = 0) {
  const nodes = structure(doc, count);
  const shoots = growCrown(nodes);
  const height = treeHeight(doc?.turns.length ?? count);
  const top = Math.max(...[...shoots.values()].map((g) => g.leaf[1]));
  const project = ([x, y, z]: XYZ) => new T.Vector3(x * 0.92, (y * height) / top, z * 0.92);
  const k = new Kit();
  const lines: number[] = [];
  const markers: { id: string; pos: XYZ }[] = [];
  function stem(points: Spline) {
    const [a, b, c, d] = points.map(project);
    const curve = new T.CubicBezierCurve3(a, b, c, d);
    let p = a;
    for (let j = 1; j <= 10; j++) {
      const q = curve.getPoint(j / 10);
      lines.push(...p.toArray(), ...q.toArray());
      p = q;
    }
  }
  // Draw only the real connections and the meridians of each bud.
  for (const [id, g] of shoots) {
    stem(g.stem);
    if (g.twig) stem(g.twig);
    const p = project(g.leaf),
      pos = p.toArray();
    const r = Math.max(0.15, Math.min(0.7, 1 / Math.sqrt(shoots.size)));
    if (doc && !nodes.get(id)?.empty) markers.push({ id, pos });
    k.ball(pos, [0.092, 0.092, 0.092], "#ffbf72", 1, 2);
    for (let j = 0; j < (small ? 3 : 6); j++) {
      const angle = (Math.PI * j) / (small ? 3 : 6);
      for (let i = 0; i < 20; i++)
        for (const t of [i, i + 1]) {
          const a = (t * Math.PI) / 10;
          lines.push(
            p.x + r * Math.cos(a) * Math.sin(angle),
            p.y + r * Math.sin(a),
            p.z + r * Math.cos(a) * Math.cos(angle),
          );
        }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
  k.group.add(
    new T.LineSegments(
      geo,
      new T.LineBasicMaterial({ color: small ? "#80c7bd" : "#afead9", transparent: true, opacity: 0.83 }),
    ),
  );
  return { model: k.finish(), markers, height };
}

export const styles = {
  forest: {
    ground: landscape,
    tree: conversationTree,
    sky: "#efe5c2",
    fog: "#eee1bc",
    accent: "#947a53",
    motes: true,
    benches: [-4, 4],
  },
  wire: {
    ground: wireGround,
    tree: wireTree,
    sky: "#0b141a",
    fog: "#0b141a",
    accent: "#85ccbc",
    motes: false,
    benches: [] as number[],
  },
};
