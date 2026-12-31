import * as T from "three";
import { Kit, halo, seed } from "../kit";

const navy = "#1c2a52",
  bright = "#65fff2",
  gold = "#ffb445";
export function courier() {
  const k = new Kit();
  k.cyl([0, 0, 0], 0.31, 1.05, "#fcfdff", 0.295, 18);
  k.cyl([0, 0.66, 0], 0.23, 0.3, "#fff0d9", 0.31, 18);
  k.cyl([0, 0.99, 0], 0.016, 0.36, "#ff4726", 0.23, 18);
  k.cyl([0, -0.55, 0], 0.32, 0.19, "#ff542b", 0.26);
  k.cyl([0, -0.71, 0], 0.19, 0.21, navy, 0.28, 14);
  k.cyl([0, -0.83, 0], 0.255, 0.065, gold, 0.24, 14, 2);
  k.ring([0, 0.22, 0.294], 0.174, 0.044, "#244262");
  k.ball([0, 0.22, 0.289], [0.158, 0.158, 0.056], "#33e4fc", 2, 2);
  k.ball([-0.04, 0.27, 0.325], [0.06, 0.04, 0.025], "#fff", 1, 2);
  for (const s of [-1, 1]) {
    k.bar([s * 0.245, -0.12, 0], [s * 0.54, -0.74, 0], 0.052, "#ff522d", 0.115);
    k.cyl([s * 0.442, -0.62, 0], 0.06, 0.28, "#ff522d", 0.13, 8);
  }
  k.cyl([0, -1.15, 0], 0.23, 0.59, "#ff8134", 0.012, 8, 2);
  k.cyl([0, -1.03, 0], 0.16, 0.38, "#fff9b8", 0.015, 8, 2);
  const model = k.finish();
  halo(model, [0, -1.03, 0.22], 1.6, 2.1, "#ff8320", 0.99);
  halo(model, [0, 0.25, -0.6], 3.7, 3.8, "#9aeaff", 0.29);
  return model;
}
export function planet() {
  const group = new T.Group();
  const surface = new T.IcosahedronGeometry(1, 9);
  const colors = [];
  const p = surface.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const v = y + 0.055 * Math.sin(x * 5 + z * 2) + 0.025 * Math.cos(z * 11);
    const bands = ["#6028aa", "#9b59f3", "#874def", "#e588ff", "#8442d2", "#b081ff"];
    const col = new T.Color(bands[Math.floor((v + 2) * 8) % bands.length]);
    colors.push(col.r, col.g, col.b);
  }
  surface.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  group.add(
    new T.Mesh(
      surface,
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.93 }),
    ),
  );
  for (const [radius, thickness, color, opacity] of [
    [1.24, 0.04, "#b6adff", 0.88],
    [1.35, 0.22, "#c79cff", 0.55],
    [1.61, 0.022, "#f7dbff", 1],
    [1.7, 0.06, "#8166ec", 0.55],
  ] as const) {
    const ring = new T.Mesh(
      new T.RingGeometry(radius, radius + thickness, 96),
      new T.MeshBasicMaterial({ color, opacity, transparent: true, side: T.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = 1.31;
    group.add(ring);
  }
  halo(group, [0, 0, -1.1], 4.6, 4.6, "#864eff", 0.59);
  group.rotation.z = 0.31;
  return group;
}
export function sky() {
  const g = new T.Group(),
    random = seed(824);
  const stars = new T.BufferGeometry();
  const points = [];
  for (let i = 0; i < 870; i++) points.push(random(), -random(), -0.035);
  stars.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.add(
    new T.Points(
      stars,
      new T.PointsMaterial({
        color: "#dfedff",
        size: 1.55,
        transparent: true,
        opacity: 0.83,
        sizeAttenuation: false,
      }),
    ),
  );
  const glints = new T.BufferGeometry();
  const brightStars = [];
  for (let i = 0; i < 50; i++) brightStars.push(random(), -random(), -0.036);
  glints.setAttribute("position", new T.Float32BufferAttribute(brightStars, 3));
  g.add(
    new T.Points(
      glints,
      new T.PointsMaterial({
        color: "#f8efff",
        size: 2.55,
        transparent: true,
        opacity: 0.81,
        sizeAttenuation: false,
      }),
    ),
  );
  halo(g, [0.24, -0.78, -0.04], 1.4, 1.04, "#095eae", 0.68);
  halo(g, [0.84, -0.63, -0.04], 1.25, 1.22, "#622aca", 0.74);
  return g;
}
export function horizon() {
  const kit = new Kit(),
    random = seed(128);
  for (let layer = 0; layer < 3; layer++) {
    const hue = ["#39468b", "#222d69", "#131c40"][layer];
    for (let i = 0; i < 32; i++) {
      const x = i * 34 - 20;
      const height = 54 + random() * 54 + Math.sin(i * 0.47) * 15 - layer * 21;
      kit.cyl([x, -4, layer * 66], 2, height * 2, hue, 82 + random() * 57, 5, 0, [0.01, random() * 2, 0]);
    }
  }
  for (let i = 0; i < 55; i++) {
    const x = random() * 1000,
      h = 8 + random() * 43;
    kit.box([x, h / 2, 199], [9 + random() * 12, h, 18], navy);
    if (i % 3 === 0) kit.box([x, h + 1, 199], [2.5, 2, 2], bright, undefined, 2);
    for (let j = 7; j < h; j += 8) kit.box([x, j, 209], [6, 1.7, 1], i % 4 ? "#567fe9" : gold, undefined, 2);
  }
  return kit.finish();
}
export function observatory() {
  const k = new Kit();
  k.cyl([0, -0.54, 0], 3.08, 0.94, "#172754", 2.4, 16);
  k.cyl([0, -0.1, 0], 3.22, 0.19, "#647698", 3.17, 16);
  k.cyl([0, -0.244, 0], 3.14, 0.048, bright, 3.12, 16, 2);
  k.cyl([0, -0.41, 0], 3, 0.08, navy, 3, 16);
  for (let i = -2; i <= 2; i++)
    k.box([i * 0.47, -0.5, 2.73], [0.32, 0.093, 0.05], i % 2 ? gold : bright, undefined, 2);
  k.cyl([-0.94, 0.18, 0], 0.39, 0.38, navy, 0.73, 10);
  k.cyl([-0.94, 0.47, 0], 0.23, 0.23, "#d4ebfd", 0.29, 10);
  k.cyl([-0.94, 0.7, 0], 0.16, 0.5, "#5a7abd", 0.23, 10);
  // A tilted parabolic dish with a raised receiver.
  const bowl = new Kit();
  bowl.cyl([0, 0, 0], 0.97, 0.41, "#b5cff5", 0.24, 20);
  bowl.cyl([0, 0.22, 0], 1.03, 0.072, bright, 0.97, 20, 2);
  bowl.cyl([0, 0.26, 0], 0.93, 0.034, "#22608c", 0.92, 20);
  for (let i = 0; i < 4; i++) {
    const t = i * Math.PI * 0.5;
    bowl.bar([0.79 * Math.cos(t), 0.27, 0.79 * Math.sin(t)], [0, 1.02, 0], 0.022, "#a4ddfd");
  }
  bowl.ball([0, 1.02, 0], [0.126, 0.126, 0.126], gold, 1, 2);
  const eye = bowl.finish();
  eye.rotation.z = -0.66;
  eye.rotation.x = 0.39;
  eye.position.set(-0.94, 1.04, 0);
  const model = k.finish();
  model.add(eye);
  halo(eye, [0, 1.02, 0.16], 0.86, 0.86, gold, 1);
  return model;
}
export function sparks() {
  const k = new Kit(),
    rand = seed(145);
  for (let i = 0; i < 66; i++) {
    const t = i * 2.4,
      r = 1 + rand() * 2.2,
      s = 0.045 + rand() * 0.07;
    k.ball(
      [Math.cos(t) * r, Math.sin(t) * r, rand() * 2],
      [s, s * 1.6, s],
      [gold, "#fff", bright, "#ab8afd"][i % 4],
      0,
      2,
    );
  }
  return k.finish();
}
