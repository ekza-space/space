import type { Ground } from "./season";
import { flight, type FlowerBed } from "./flight";
import * as T from "three";
import { Kit, seed, type XYZ } from "../academy/kit";
import { islandGates, groveTree, islands, gateDistance, bridgeHalfWidth, radius, inset } from "./islands";
import layout from "./layout.json";

const tau = Math.PI * 2;
const { sin, cos } = Math;

const blossom = ["#fffdfa", "#fff9de", "#fff2d8", "#ffc407", "#ff9227", "#ff6251", "#a087fa"];
const crowns = [
  ["#79af22", "#9bc93f", "#317841", "#c0c839"],
  ["#ffaf98", "#ffd2c6", "#f6898e", "#ffc8b5"],
  ["#49985c", "#89c946", "#a6d94d", "#75ab39"],
];

// Templates are baked once. Vertex height gives stems and leaf tips more
// freedom to bend than their anchored roots.
class Sprig {
  private points: number[] = [];
  private colors: number[] = [];
  private flex: number[] = [];
  vertex(p: XYZ, tone: number, bend: number) {
    this.points.push(...p);
    this.colors.push(tone, tone, tone);
    this.flex.push(bend);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute("flex", new T.Float32BufferAttribute(this.flex, 1));
    g.computeVertexNormals();
    return g;
  }
}
function daisy() {
  const b = new Sprig();
  const stem: XYZ = [0.04, 0.55, 0.09];
  // A pinwheel of cupped petals around a raised disc.
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7;
    const point = (r: number, y: number, d = 0): XYZ => [
      stem[0] + sin(a + d) * r,
      y,
      stem[2] + cos(a + d) * r,
    ];
    const tip = point(0.102, 0.58),
      l = point(0.077, 0.567, -0.41),
      m = point(0.077, 0.567, 0.41);
    for (const p of [stem, l, tip, stem, tip, m]) b.vertex(p, p === stem ? 0.45 : 1.55, 0.069);
  }
  return b.geometry();
}
function leaves(r: () => number, mobile: boolean) {
  const b = new Sprig();
  for (let j = 0; j < (mobile ? 48 : 102); j++) {
    const u = r() * 2 - 1,
      a = r() * tau,
      rad = Math.sqrt(1 - u * u),
      v = r() * tau;
    const x = cos(a) * rad,
      y = u * 0.64,
      z = sin(a) * rad;
    const length = 0.09 + r() * 0.105,
      w = length * 0.55;
    const d = cos(v) * length,
      f = sin(v) * length;
    const shade = 0.76 + y * 0.52 + r() * 0.38;
    const base: XYZ = [x - d, y + 0.09, z - f],
      tip: XYZ = [x + d, y - 0.11, z + f];
    for (const p of [
      base,
      [x + w * sin(v), y + 0.055, z - w * cos(v)],
      tip,
      base,
      tip,
      [x - w * sin(v), y + 0.055, z + w * cos(v)],
    ] as XYZ[]) {
      b.vertex(p, shade, p === base ? 0.024 : 0.085);
    }
  }
  return b.geometry();
}

type Instance = { at: XYZ; size: XYZ; angle: number; color: string };
function batch(geometry: T.BufferGeometry, items: Instance[], time: { value: number }, shade: boolean) {
  const material = new T.MeshLambertMaterial({
    vertexColors: geometry.hasAttribute("color"),
    side: T.DoubleSide,
  });
  if (geometry.hasAttribute("flex")) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.meadowTime = time;
      shader.vertexShader =
        "uniform float meadowTime; attribute float flex;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
    #include <begin_vertex>
    vec3 anchor=instanceMatrix[3].xyz;
    float wave=sin(meadowTime*1.72+anchor.x*.85+anchor.z*.65);
    transformed.x+=flex*(wave+.5*sin(meadowTime*2.66+anchor.z*2.));
    transformed.z+=flex*.46*wave;
   `,
        );
    };
  }
  const mesh = new T.InstancedMesh(geometry, material, items.length);
  const temp = new T.Object3D(),
    c = new T.Color();
  items.forEach(({ at, size, angle, color }, index) => {
    temp.position.set(...at);
    temp.scale.set(...size);
    temp.rotation.y = angle;
    temp.updateMatrix();
    mesh.setMatrixAt(index, temp.matrix);
    mesh.setColorAt(index, c.set(color));
  });
  mesh.receiveShadow = true;
  mesh.castShadow = shade;
  return mesh;
}
// Soft, overlapping patches on the planted banks, away from walkable lanes.
// Each tuple gives the centre, width, height and depth radii in world space.
const drifts: [number, number, number, number, number, number][] = [
  [-3.24, .24, 19.35, 1.18, .52, 1.41],
  [-2.64, .16, 20.25, .71, .31, .75],
  [3.42, .33, 22.14, 1.36, .51, 1.22],
  [2.77, .23, 21.41, .83, .4, .94],
  [-5.88, .85, 2.45, 1.15, .53, 1.64],
  [-5.38, .84, 3.66, .69, .28, .71],
  [5.66, .86, 1.25, .9, .4, 1.24],
  [6.04, .85, 2.42, .97, .32, .94],
];

export function growMeadow(mobile: boolean, ground: Ground) {
  const winter = ground === "snow";
  const r = seed(58217),
    time = { value: 0 },
    k = new Kit();
  const patches = ground === "drifts" ? drifts : [];
  for (const [x, y, z, w, h, d] of patches) {
    // Bake into the existing terrain batch. No extra materials or colliders.
    k.ball([x, y - .045, z], [w * 1.06, h * .84, d * 1.06], "#bcd9ee", 2);
    k.ball([x, y, z], [w, h, d], "#f5fbff", 2);
    // Vary the edge facing the path so the snow melts into the grass.
    k.ball([x - Math.sign(x) * w * .63, y, z - d * .36],
      [w * .57, h * .63, d * .6], "#e4f5ff", 2);
  }
  const pick = (set: string[]) => set[Math.floor(r() * set.length)];
  const grass: [number, number, number, number][] = [],
    petals: Instance[] = [],
    flowers: Instance[] = [],
    boughs: Instance[] = [],
    caps: Instance[] = [];
  const beds: FlowerBed[] = [];
  const thin = seed(147);
  function plant(x: number, y: number, z: number, scale: number, dense: boolean) {
    const height = scale * (0.52 + r() * 0.61);
    const angle = r() * tau;
    // Keep consuming the same seed under the snow so switching styles
    // doesn't move any of the trees or change the surrounding flowers.
    const buried = patches.some(([cx, , cz, w, , d]) =>
      ((x - cx) / w) ** 2 + ((z - cz) / d) ** 2 < 1);
    if (!winter && !buried) grass.push([x, y - 0.034, z, height]);
    if (r() > (dense ? 0.32 : 0.12)) return;
    const s = scale * (0.72 + r() * 0.68);
    const color = pick(blossom);
    // Thin flowers independently so trees and flower colours match across devices.
    if (winter || (mobile && thin() > 0.61) || buried) return;
    const stem = { at: [x, y, z] as XYZ, size: [s, s, s] as XYZ, angle };
    petals.push({ ...stem, color });
    flowers.push({ ...stem, color: "#ffffff" });
  }
  function tree(x: number, y: number, z: number, h: number, palette: number) {
    const tone = winter ? ["#bed9fa", "#e4f2ff", "#9fb6df", "#f7fbff"] : crowns[palette],
      lean = (r() - 0.5) * h * 0.19;
    const at = (u: number, v: number, w: number): XYZ => [x + h * u + lean * v, y + h * v, z + h * w];
    const bark = "#522f21";
    const fork = at(0.023, 0.44, 0.03);
    const knee = at(-0.014, 0.215, 0.025);
    k.bar([x, y - 0.08, z], knee, h * 0.041, bark, h * 0.057, 9);
    k.bar(knee, fork, h * 0.032, bark, h * 0.041, 9);
    k.ball(knee, [h * 0.041, h * 0.043, h * 0.041], bark, 1);
    k.ball(fork, [h * 0.036, h * 0.038, h * 0.036], bark, 1);
    k.bar(fork, at(0.045, 0.86, 0), h * 0.016, bark, h * 0.036, 8);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      k.bar(at(0, 0.154, 0), at(0.133 * sin(a), 0.002, 0.133 * cos(a)), 0.025, bark, h * 0.029, 6);
    }
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        radius = 0.335 * (1 - i / 15),
        u = sin(a) * radius,
        v = cos(a) * radius;
      const node = at(u * 0.7, 0.49 + i * 0.029, v * 0.7);
      const end = at(u, 0.67 + i * 0.026 + r() * 0.096, v);
      const start = i < 7 ? fork : at(0.032, 0.69, 0.012);
      const elbow = at(u * 0.42, 0.49 + i * 0.026, v * 0.24);
      k.bar(start, elbow, h * 0.016, bark, h * 0.021, 6);
      k.ball(elbow, [h * 0.017, h * 0.017, h * 0.017], bark, 0);
      k.bar(elbow, node, h * 0.012, bark, h * 0.017, 6);
      k.bar(node, end, 0.026, bark, h * 0.013, 6);
      for (let j = 0; j < 3; j++) {
        const s = h * (0.117 + r() * 0.075);
        const pos: XYZ = [
          end[0] + (r() - 0.5) * s * 1.4,
          end[1] + (r() - 0.5) * s,
          end[2] + (r() - 0.5) * s * 1.4,
        ];
        const color = pick(tone);
        caps.push({ at: pos, size: [s * 0.91, s * 0.54, s * 0.91], angle: a, color });
        // Consume the same seed even when skipping the summer foliage.
        if (winter) {
          if (h > 7.5) r();
          continue;
        }
        boughs.push({ at: pos, size: [s, s, s], angle: a, color });
        if (h > 7.5)
          boughs.push({
            at: [pos[0], pos[1] + 0.072, pos[2]],
            size: [s * 1.04, s, s * 1.045],
            angle: -a + 0.4,
            color: pick(tone),
          });
      }
    }
  }
  // A hanging bed has a shallow green crest and a darker stone underside.
  function mound(x: number, z: number, w: number, d: number, y: number, h: number, dense = false) {
    k.ball([x, y - 0.42, z], [w, 0.43 + h, d], winter ? "#ebf6ff" : "#446524", 2);
    k.ball([x, y - 0.92, z], [w * 0.97, 0.9, d * 0.97], winter ? "#7891b4" : "#5c6348", 1);
    const n = Math.ceil(w * d * (dense ? 23 : 9));
    for (let j = 0; j < n; j++) {
      const a = r() * tau,
        t = Math.sqrt(r()) * 0.94;
      plant(
        x + w * t * cos(a),
        y - 0.44 + (0.43 + h) * Math.sqrt(1 - t * t),
        z + d * t * sin(a),
        0.72 + 0.55 * r(),
        dense,
      );
    }
  }
  // Beds hug the side of each bridge. Their inside edges never cross the
  // central pedestrian lane or a portal trigger.
  function border(dx: number, dz: number, start: number, end: number, width: number, arrival = false) {
    if (start >= end) return;
    for (const side of [-1, 1]) {
      const at = (s: number, t: number): XYZ => [dx * t + dz * s * side, 0, dz * t - dx * s * side];
      const step = arrival ? 0.113 : 0.29;
      const span = end - start;
      const center = at(width + 0.055, start + span / 2);
      k.box([center[0], -0.077, center[2]], [0.68, 0.22, span], winter ? "#c9ddf4" : "#3d5d24", [0, Math.atan2(dx, dz), 0]);
      for (let t = start; t < end; t += step) {
        const wide = arrival && t < 24 ? 1.18 + 0.34 * sin(t * 1.6) : 0.42;
        const [x, , z] = at(width + (r() - 0.38) * wide, t);
        if (arrival && r() > 0.38) {
          const [a, , b] = at(width + 0.52, t);
          k.ball([a, -0.25, b], [0.79, 0.44, 0.72], winter ? "#eff7ff" : "#466729", 0);
        }
        plant(x, 0.021, z, arrival ? 1.1 : 0.88, arrival);
        if (arrival) {
          const [a, , b] = at(width - 0.18 + r() * 0.39, t);
          plant(a, 0.024, b, 0.72 + r() * 0.68, true);
        }
      }
    }
  }
  border(0, 1, 13.7, 30, 1.79, true);
  border(0, 1, 30, 54, 1.79);
  for (const id of islandGates) {
    const {
      forward: [x, , z],
    } = islands[id];
    border(x, z, 14.4, gateDistance - inset - radius, bridgeHalfWidth + 0.03);
    for (const s of [-1, 1]) {
      const facing = gateDistance - groveTree[1];
      tree(
        facing * x + z * groveTree[0] * s,
        0.34,
        facing * z - x * groveTree[0] * s,
        groveTree[2],
        id === "Piano" ? 1 : 2,
      );
      for (let i = 0; i < 82; i++) {
        const a = 0.55 + r() * 1.77,
          t = radius - 0.58 - r() * 1.63;
        const u = t * sin(a) * s,
          v = gateDistance - inset + t * cos(a);
        plant(x * v + z * u, 0.043, z * v - x * u, 0.86, true);
      }
    }
  }
  for (const g of Object.values(layout.gates)) {
    const along = Math.hypot(g.center[0], g.center[2]);
    border(g.forward[0], g.forward[2], 14.42, along - 6.1, 1.83);
  }
  // The two primary groves frame the approach. Trunks stand outside the
  // walkable disc, midway between the arrival and diagonal bridges.
  for (const side of [-1, 1]) {
    const x = side * 7.54,
      z = 17.16;
    mound(x, z, 4.36, 4.7, 0, 0.49, true);
    tree(x, 0.38, z, side === 1 ? 8.74 : 8.36, side === 1 ? 1 : 0);
    mound(side * 3.13, 18.96, 1.59, 2.4, -0.08, 0.44, true);
    mound(side * 3.42, 22.43, 1.86, 2.52, -0.04, 0.54, true);
    mound(side * 4.32, 12.05, 2.22, 2.41, 0.006, 0.178, true);
    if (!winter) mound(side * 5.91, 2.3, 1.44, 2.81, 0.806, 0.095, true);
    beds.push([side * 2.15, 17.9], [side * 3.5, 12.6], [side * 5.85, 2.7], [side * 2.65, 21.3]);
    if (!mobile) beds.push([side * 5.43, 16.25], [side * 5.13, -2.6]);
  }
  // Another pair follows the inside edge of the arrival beds, visible on
  // narrower portrait cameras while the outer butterflies visit the groves.
  beds.push([-1.55, 15.55], [1.55, 15.65]);
  const bearings = [
    ...Object.values(islands),
    ...Object.values(layout.gates).filter((g) => Math.abs(g.center[2]) < 50),
    { forward: [0, 0, 1] },
  ]
    .map((g) => Math.atan2(g.forward[0], g.forward[2]))
    .sort((a, b) => a - b);
  bearings.forEach((start, i) => {
    const end = bearings[i + 1] ?? bearings[0] + tau,
      angle = (start + end) / 2;
    if (Math.abs(angle) < 0.45) return;
    const x = sin(angle),
      z = cos(angle);
    // Limit the bed to the rim even where several spokes are absent.
    const span = Math.min(3.2, (end - start) * 7.8 - 1.6);
    if (span < 1.17) return;
    mound(x * 15.3, z * 15.3, span, span, 0, 0.38);
    const sight = Math.abs(x * 15.56) / (25.75 - z * 15.56);
    tree(
      x * 15.56,
      0.31,
      z * 15.56,
      Math.abs(sight - 0.61) < 0.225 ? 2.35 : 3.85 + 1.96 * r(),
      [2, 0, 1, 2][i % 4],
    );
    mound(x * 12.23, z * 12.23, 1.37, 1.6, 0, 0.13, true);
    beds.push([x * 12.23, z * 12.23]);
  });
  // The terrace lawn stops short of the portal and the sloped outer steps.
  for (let i = 0; !winter && i < 780; i++) {
    const a = r() * tau,
      t = 5.5 + r() * 1.94,
      x = sin(a) * t;
    if (Math.abs(x) < 4.35) continue;
    plant(x, 0.81, cos(a) * t, 0.66, true);
  }
  const root = k.finish();
  if (winter) {
    // No grass, insects, pollen or flower batches in the snow.
    root.add(batch(new T.IcosahedronGeometry(1, mobile ? 0 : 1), caps, time, true));
    return { root, time, air: null, fly: null, planting: null };
  }
  const stem = new Kit();
  stem.bar([0, 0, 0], [0.04, 0.55, 0.09], 0.007, "#5b9435", 0.011, 4);
  stem.ball([0.04, 0.562, 0.09], [0.033, 0.026, 0.033], "#ffae00", 0);
  const bloom = stem.finish();
  const head = bloom.children[0] as T.Mesh<T.BufferGeometry, T.Material>;
  head.material.dispose();
  const centers = head.geometry;
  const heights = centers.getAttribute("position");
  centers.setAttribute(
    "flex",
    new T.Float32BufferAttribute(
      Array.from({ length: heights.count }, (_, i) => heights.getY(i) * 0.125),
      1,
    ),
  );
  root.add(
    batch(daisy(), petals, time, false),
    batch(centers, flowers, time, false),
    batch(new T.IcosahedronGeometry(1, mobile ? 0 : 1), caps, time, true),
    batch(leaves(r, mobile), boughs, time, false),
  );
  // Carry the movement along the bridges and onto the planted gate islands.
  for (const { forward: [x, , z] } of [...Object.values(islands), ...Object.values(layout.gates)]) {
    beds.push([x * 22 + z * 1.78, z * 22 - x * 1.78]);
  }
  for (const { forward: [x, , z] } of Object.values(islands)) {
    const t = gateDistance - inset;
    beds.push([x * t - z * 5.22, z * t + x * 5.22]);
    if (!mobile) beds.push([x * t + z * 5.22, z * t - x * 5.22]);
  }
  const { swarm, dust, fly } = flight(beds, flowers, time, mobile);
  const air = new T.Group();
  air.add(swarm, dust);
  root.add(air);
  // Interleave regions so lower draw budgets thin the entire landscape evenly.
  const planting = (i: number): [number, number, number, number] => {
    const [x, y, z, h] = grass[Math.floor(((i * 0.61803398875) % 1) * grass.length)];
    const jitter = Math.abs(x) < 12 && z > 9 ? 0.25 : 0.128;
    return [x + jitter * sin(i * 8.83), y, z + jitter * cos(i * 7.31), h];
  };
  return { root, time, air, dust, fly, planting };
}
