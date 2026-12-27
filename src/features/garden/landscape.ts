import * as T from "three";
import { Kit, seed, halo, canvasMap, type XYZ } from "../academy/kit";
import { Foliage, lantern } from "./botany";

function moss(radius: number) {
  const map = canvasMap(1024, 1024),
    c = map.image.getContext("2d")!,
    r = seed(150);
  c.fillStyle = "#727742";
  c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5900; i++) {
    const radius = 2 + r() ** 4 * 83;
    const x = r() * 1024,
      y = r() * 1024;
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, r() > 0.45 ? "#283c23aa" : "#c3ab5655");
    g.addColorStop(1, "#49512600");
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2 * radius + 8, 2 * radius + 8),
    new T.MeshStandardMaterial({ map }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.011;
  return mesh;
}
export function landscape(plots: XYZ[], radius: number) {
  const k = new Kit(),
    r = seed(1217);
  const leaves = new Foliage(r, ["#899338", "#a9ae51", "#516626", "#5a732c", "#384826", "#91a54d"]);
  k.group.add(moss(radius));
  // Hills and two irregular rings of tall cedar trunks enclose the clearing.
  for (let i = 0; i < 150; i++) {
    const a = i * 2.4,
      d = radius + 1.9 + Math.pow(r(), 1.42) * 28;
    const x = d * Math.sin(a),
      z = d * Math.cos(a);
    const h = 10 + r() * 14,
      w = 0.22 + r() * 0.5;
    const top: XYZ = [x + 1.6 * r() - 0.8, h, z + r() - 0.5];
    k.bar([x, -2, z], top, w, "#342e22", 0.126, 9);
    if (i % 4 === 0) k.ball([x, -1.18, z], [7, 2.1 + r() * 2, 6], "#3e5229", 1);
    for (let j = 0; j < 5; j++) {
      const b = a + j * 2.39,
        y = 4.9 + j * 1.85 + r() * 2;
      if (y >= h) break;
      const tip: XYZ = [x + Math.sin(b) * (2 + r() * 2), y + 1.6, z + Math.cos(b) * 3.3];
      k.bar([x, y, z], tip, 0.15, "#393324", 0.04, 6);
      leaves.tuft(tip, 3.9, 1.78, 54, 0.68);
    }
  }
  for (let i = 0; i < radius * 3; i++) {
    const a = i * 2.4,
      d = radius + 0.7 + r() * 2.2;
    k.ball(
      [d * Math.sin(a), -0.13, d * Math.cos(a)],
      [1.6, 0.65 + r(), 1.6],
      i % 2 ? "#556337" : "#434e34",
      1,
    );
  }
  // Lower, cool-toned understory shows through the tall trunks in the mist.
  const under = new Foliage(r, ["#394728", "#6c7d39", "#4b612e", "#748548"]);
  for (let i = 0; i < 122; i++) {
    const a = i * 2.4,
      d = radius + 1.85 + r() * 9,
      x = d * Math.sin(a),
      z = d * Math.cos(a);
    const h = 0.43 + Math.pow(r(), 2) * 3.72;
    if (h > 1.3) k.bar([x, -0.2, z], [x + 0.25, h, z], 0.085, "#453825", 0.04, 6);
    under.tuft([x + 0.25, h, z], 2.08, 1.34, 76, 0.32);
  }
  k.group.add(under.finish());
  // Recessed stone path, kept flush with the single walkable floor collider.
  for (let i = 0; i < (radius - 1) / 0.775; i++) {
    const z = 0.72 + i * 0.775,
      x = 0.31 * Math.sin(i * 0.65);
    k.cyl([x, 0.007, z], 0.665, 0.041, i % 2 ? "#aa9c7e" : "#c0b091", 0.68, 8, 0, [0, i * 0.733, 0]);
    for (const s of [-1, 1])
      k.cyl([x + s * 0.82, 0.001, z + r() * 0.28], 0.25 + r() * 0.26, 0.036, "#938974", 0.31, 7);
  }
  for (let i = 0; i < 2300; i++) {
    const x = (2 * r() - 1) * radius,
      z = (2 * r() - 1) * radius;
    if ((z > 0 && Math.abs(x) < 1.44) || plots.some(([px, , pz]) => Math.hypot(x - px, z - pz) < 1.9))
      continue;
    if (i % 9 === 0) {
      const w = 0.08 + r() * 0.54;
      k.ball([x, -0.06, z], [w, w * 0.61, w * 0.84], i % 2 ? "#6a6654" : "#5f6547", 0);
    }
    const y = r() * 0.22;
    leaves.tuft([x, y * 0.61, z], 0.37, 0.14, 10, 0.097);
    if (i % 11 === 0)
      for (let f = 0; f < 4; f++)
        k.ball(
          [x + r() * 0.31, y + 0.16, z + r() * 0.31],
          [0.045, 0.056, 0.046],
          f % 2 ? "#faf1c1" : "#d6a049",
          0,
        );
  }
  for (const s of [-1, 1]) {
    for (const z of [1.32, 6.36, 10.6]) lantern(k, s * (z < 2 ? 2.45 : 1.75), z);
    // Resting benches on either side of the main path.
    for (const z of [4.5, 6.25]) k.box([s * 4, 0.205, z], [0.54, 0.41, 0.19], "#51483a");
    for (const dx of [-0.21, 0, 0.21]) k.box([s * 4 + dx, 0.461, 5.375], [0.19, 0.084, 2.38], "#754833");
  }
  // A fork in the path leads to the public avenue on either side.
  for (const side of [-1, 1])
    for (let i = 0; i < radius * 1.2; i++) {
      const z = 1.5 - i * 0.76;
      const x = side * Math.min(4.05, 1 + i * 0.54);
      k.cyl([x, 0.006, z], 0.41, 0.03, i % 2 ? "#aa9c7e" : "#acaa85", 0.42, 8, 0, [0, i * 0.733, 0]);
      if (i % 10 === 8) lantern(k, side * 3, z);
    }
  for (const [x, , z] of plots) {
    k.cyl([x, 0.035, z], 1.65, 0.115, "#696659", 1.695, 48);
    k.cyl([x, 0.123, z], 1.54, 0.08, "#9f9376", 1.56, 48);
    k.cyl([x, 0.171, z], 1.392, 0.026, "#473323", 1.41, 48);
    k.ring([x, 0.173, z], 1.485, 0.018, "#d1a35f", [-Math.PI / 2, 0, 0]);
    for (let i = 0; i < 26; i++) {
      const a = 2.4 * i;
      leaves.tuft([x + Math.cos(a) * 1.11, 0.26, z + Math.sin(a) * 1.11], 0.27, 0.14, 13, 0.126);
    }
    halo(k.group, [x, 0.015, z], 6.9, 5.35, "#272013", 0.82, true);
  }
  k.group.add(leaves.finish());
  halo(k.group, [-8, 7.4, -20], 22, 22, "#ffe0a6", 0.78);
  const scene = k.finish();
  scene.traverse((o) => {
    o.castShadow = false;
  });
  return scene;
}
