import * as T from "three";
import { blades, display, label, surface } from "./textures";
import type { Metrics } from "./session";

// The room is static. Bake highlights into the three pairs of faces and batch
// the steelwork, ducts and rack rails into one instanced draw.
export function hall() {
  const root = new T.Group();
  const hardware: { matrix: T.Matrix4; color: T.Color }[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tint: string, rz = 0) => {
    const matrix = new T.Matrix4().makeRotationZ(rz);
    matrix.scale(new T.Vector3(w, h, d));
    matrix.setPosition(x, y, z);
    hardware.push({ matrix, color: new T.Color(tint) });
  };
  const panel = (map: T.Texture, x: number, y: number, z: number, w: number, h: number, ry = 0, rx = 0) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0, "YXZ");
    root.add(mesh);
    return mesh;
  };
  const frame = "#1a2127",
    rim = "#44525a",
    ink = "#090d11",
    light = "#e1f4fb",
    accent = "#ff9d42";
  // Alternate the two rows, starting beside the monitor.
  const lamps: number[][] = [];
  const racks = new Set<unknown>();
  const cabinets = [blades(1), blades(2), blades(3)];
  const length = 12;
  box(0, 4.35, 1, 7, 0.2, length, ink);
  for (let i = 0; i < 24; i++) {
    const z = -4.75 + i * 0.5;
    box(0, 4.21, z, 5.8, 0.08, 0.485, i % 2 ? "#293139" : "#252d33");
    if (i % 4 === 0) {
      box(0, 4.025, z, 5.7, 0.16, 0.154, frame);
      box(0, 4.087, z + 0.012, 5.7, 0.025, 0.173, rim);
      box(0, 3.966, z, 5.7, 0.035, 0.178, "#34404a");
      box(0, 3.926, z, 5.7, 0.04, 0.145, ink);
    }
    for (let j = 0; j < 4; j++) box(0, 3.865, z - 0.19 + j * 0.125, 1.18, 0.065, 0.037, "#36414a");
  }
  for (const s of [-1, 1]) {
    const ry = (-s * Math.PI) / 2;
    // Long overhead cable channels and separate bus bars.
    for (const [x, y, w, h, tint] of [
      [0.6, 3.89, 0.054, 0.14, rim],
      [0.65, 3.86, 0.043, 0.09, ink],
      [0.72, 3.86, 0.06, 0.085, "#ad5d27"],
      [0.85, 3.84, 0.086, 0.16, "#525f65"],
      [1.09, 3.8, 0.36, 0.19, ink],
      [1.09, 3.695, 0.25, 0.04, "#5c6872"],
      [1.5, 3.91, 0.16, 0.12, "#34424e"],
      [1.83, 3.65, 0.24, 0.25, "#2e373e"],
      [2.26, 3.75, 0.34, 0.49, ink],
      [2.78, 3.27, 0.72, 0.24, "#343e46"],
      [2.54, 3.16, 0.22, 0.07, rim],
      [2.5, 3.1, 0.12, 0.048, ink],
      [2.52, 0.11, 0.14, 0.22, ink],
      [2.46, 0.17, 0.05, 0.024, rim],
      [2.48, 0.06, 0.1, 0.036, "#62666a"],
      [2.86, 3.92, 0.1, 0.69, "#1b242c"],
    ] as const)
      box(s * x, y, 1, w, h, length, tint);
    for (let i = 0; i < 6; i++) {
      const z = -4 + i * 2;
      box(s * 1.09, 3.654, z, 0.19, 0.04, 1.71, light);
      box(s * 1.09, 3.637, z, 0.14, 0.03, 1.7, "#ffffff");
      box(s * 1.88, 3.508, z, 0.18, 0.033, 1.75, "#101a23");
      box(s * 1.89, 3.483, z, 0.045, 0.02, 1.7, "#ff9b43");
      box(s * 2.39, 3.42, z, 0.02, 0.08, 1.91, rim);
      box(s * 1.74, 3.85, z + 0.95, 1.62, 0.08, 0.1, rim);
      box(s * 1.76, 3.75, z + 0.95, 1.67, 0.07, 0.08, ink);
    }
    for (let i = 0; i < 12; i++) {
      const z = -4.5 + i;
      box(s * 2.88, 1.62, z, 0.71, 2.96, 0.991, frame);
      box(s * 2.57, 1.61, z, 0.21, 2.92, 0.91, ink);
      racks.add(panel(cabinets[(i + (s + 1)) % 3], s * 2.459, 1.49, z, 0.89, 2.46, ry));
      const slot = i * 2 + (s < 0 ? 0 : 1);
      const lights = (lamps[slot] = [hardware.length]);
      box(s * 2.381, 2.77, z, 0.036, 0.023, 0.82, ink);
      lights.push(hardware.length);
      box(s * 2.389, 1.52, z + 0.427, 0.022, 2.4, 0.022, ink);
      lights.push(hardware.length);
      box(s * 2.381, 0.23, z, 0.036, 0.023, 0.82, ink);
      panel(label(s < 0 ? "A" : "B", i + 1), s * 2.456, 2.925, z, 0.89, 0.193, ry);
      for (const edge of [-1, 1]) {
        box(s * 2.46, 1.64, z + edge * 0.471, 0.12, 2.95, 0.052, "#222c34");
        box(s * 2.4, 1.64, z + edge * 0.488, 0.009, 2.94, 0.008, "#526069");
        box(s * 2.427, 1.64, z + edge * 0.442, 0.038, 2.92, 0.013, ink);
      }
      box(s * 2.44, 2.768, z, 0.07, 0.054, 0.91, "#38444a");
      box(s * 2.44, 0.24, z, 0.07, 0.046, 0.91, "#39464e");
      box(s * 2.41, 1.44, z - 0.379, 0.085, 0.45, 0.057, "#05090d");
      box(s * 2.363, 1.44, z - 0.379, 0.012, 0.39, 0.021, "#5c686d");
      for (let j = 0; j < 8; j++) {
        box(
          s * 2.57,
          3.39,
          z - 0.42 + 0.117 * j,
          0.088,
          0.32,
          0.068,
          j === 2 || j === 3 ? "#93552c" : "#242a2f",
        );
      }
      if (i % 3 === 0) {
        box(s * 2.37, 1.64, z - 0.49, 0.11, 3.29, 0.125, "#303a40");
        box(s * 2.302, 1.68, z - 0.49, 0.033, 2.98, 0.081, ink);
        box(s * 2.28, 1.69, z - 0.49, 0.03, 2.77, 0.029, light);
        box(s * 2.26, 0.235, z - 0.49, 0.025, 0.12, 0.04, accent);
        box(s * 2.32, 3.39, z - 0.49, 0.105, 0.7, 0.105, rim, 0.52 * s);
      }
    }
  }
  // Recessed monitor frame and service door at the opposite end of the aisle.
  for (const s of [-1, 1]) {
    const z = s === 1 ? -5 : 7;
    box(0, 2.1, z - s * 0.08, 6.1, 4.35, 0.15, "#303a41");
    for (let i = -6; i <= 6; i++) {
      box(i * 0.42, 2.1, z, 0.41, 4.2, 0.045, "#222c33");
      box(i * 0.42 - 0.206, 2.1, z + s * 0.023, 0.01, 4.2, 0.009, rim);
    }
    for (const a of [-1, 1]) {
      box(a * 2.26, 1.94, z + s * 0.07, 0.21, 3.87, 0.15, frame);
      box(a * 2.268, 1.89, z + s * 0.15, 0.039, 3.67, 0.036, "#657077");
      box(a * 2.22, 1.9, z + s * 0.18, 0.016, 2.48, 0.018, accent);
    }
    for (const y of [0.24, 3.39, 3.56, 3.78]) box(0, y, z + s * 0.13, 4.42, 0.12, 0.098, frame);
    box(0, 3.28, z + s * 0.145, 3.5, 0.04, 0.018, light);
  }
  box(0, 1.88, -4.88, 4.2, 2.38, 0.26, ink);
  box(0, 1.89, -4.75, 4.13, 2.24, 0.07, rim);
  box(0, 1.89, -4.704, 4.11, 2.22, 0.04, "#070b0e");
  const monitor = surface(1440, 720, (c) => display(c));
  const screen = panel(monitor, 0, 1.89, -4.674, 4.008, 2.02);
  for (let i = 0; i < 58; i++) box(-1.99 + 0.07 * i, 0.485, -4.862, 0.033, 0.29, 0.19, "#10171d");
  for (const s of [-1, 1]) {
    box(s * 0.77, 1.59, 6.856, 1.52, 3.18, 0.15, frame);
    box(s * 0.77, 1.58, 6.765, 1.43, 3.05, 0.05, "#35414a");
    box(s * 0.77, 2.12, 6.71, 1.27, 0.63, 0.1, ink);
    box(s * 0.77, 1.13, 6.69, 0.75, 0.062, 0.1, rim);
    box(s * 1.68, 1.58, 6.79, 0.055, 3.14, 0.18, accent);
  }
  const sign = surface(800, 200, (c) => {
    c.fillStyle = "#151d22";
    c.fillRect(0, 0, 800, 200);
    c.fillStyle = "#ffd09a";
    c.font = "bold 80px monospace";
    c.fillText("←  PORTAL HALL", 57, 130);
  });
  const exit = panel(sign, 0, 2.88, 6.71, 2, 0.5, Math.PI);
  const geo = new T.BoxGeometry();
  const normals = geo.getAttribute("normal"),
    colors = [];
  for (let i = 0; i < normals.count; i++) {
    const n = normals.getY(i),
      f = n > 0 ? 1.35 : n < 0 ? 0.69 : normals.getX(i) ? 0.97 : 0.79;
    colors.push(f, f, f);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const steel = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    hardware.length,
  );
  hardware.forEach((v, i) => {
    steel.setMatrixAt(i, v.matrix);
    steel.setColorAt(i, v.color);
  });
  root.add(steel);
  // Soft diffusion at the work lights, baked once, no postprocessing passes.
  const bloom = surface(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#c6ebff60");
    g.addColorStop(0.24, "#afdfff21");
    g.addColorStop(1, "#b5dfff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const bar = panel(bloom, s * 1.09, 3.605, -4 + 2 * i, 1.12, 3, 0, Math.PI / 2);
      bar.material.transparent = true;
      bar.material.blending = T.AdditiveBlending;
      bar.material.depthWrite = false;
    }
    for (let i = 0; i < 4; i++) {
      const strip = panel(bloom, s * 2.24, 1.66, -4.99 + 3 * i, 0.9, 4.74, (-s * Math.PI) / 2);
      strip.material.transparent = true;
      strip.material.blending = T.AdditiveBlending;
      strip.material.depthWrite = false;
    }
  }
  const amber = new T.Color("#ff9c34"),
    standby = new T.Color("#384550");
  const update = (stats?: Metrics) => {
    lamps.forEach((parts, i) => {
      const tint = i < (stats?.gpu ?? 0) ? amber : standby;
      for (const id of parts) steel.setColorAt(id, tint);
    });
    if (steel.instanceColor) steel.instanceColor.needsUpdate = true;
    display((monitor.image as HTMLCanvasElement).getContext("2d")!, stats);
    monitor.needsUpdate = true;
  };
  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof T.InstancedMesh) obj.dispose();
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose();
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });
  };
  return { root, update, dispose, screen, exit, racks };
}
