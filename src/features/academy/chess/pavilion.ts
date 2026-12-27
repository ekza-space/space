import * as T from "three";
import { Kit, seed, canvasMap, halo } from "../kit";
import { pine } from "./pine";
import { lake } from "./lake";

const wood = "#694431",
  board = "#39271f",
  trim = "#a57550",
  brass = "#b69361",
  metal = "#242625";

function limestone() {
  const map = canvasMap(1792, 1344),
    c = map.image.getContext("2d")!,
    r = seed(1886);
  c.fillStyle = "#73624f";
  c.fillRect(0, 0, 1792, 1344);
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 12; j++) {
      c.fillStyle = "hsl(35 19% " + (46 + 6 * r()) + "%)";
      c.fillRect(128 * i, 112 * j, 127, 111);
    }
  for (let i = 0; i < 67000; i++) {
    c.fillStyle = r() < 0.45 ? "#49332318" : "#fff2dc1d";
    c.fillRect(r() * 1792, r() * 1344, 1 + r() * 4, 1 + r());
  }
  // Brass expansion strips set into a border of smoked stone.
  for (const inset of [113, 120, 181, 187]) {
    c.lineWidth = inset === 120 ? 52 : 1.75;
    c.strokeStyle = inset === 120 ? "#44382b" : "#b49059";
    c.strokeRect(inset, inset, 1792 - inset * 2, 1344 - inset * 2);
  }
  const edge = c.createRadialGradient(896, 650, 160, 896, 660, 935);
  edge.addColorStop(0, "#26191135");
  edge.addColorStop(0.7, "#2c1a1752");
  edge.addColorStop(1, "#1b1005cf");
  c.fillStyle = edge;
  c.fillRect(0, 0, 1792, 1344);
  // Sunlight through the mullions. Projection is baked into the stone only.
  c.save();
  c.transform(1, 0, 0.49, 1, -130, 0);
  c.filter = "blur(7px)";
  const light = c.createLinearGradient(0, 84, 0, 1170);
  light.addColorStop(0, "#ffedc792");
  light.addColorStop(0.85, "#ffe2ab70");
  light.addColorStop(1, "#ffedcb00");
  c.fillStyle = light;
  for (let i = 0; i < 6; i++) {
    c.fillRect(340 + i * 215, 88, 197, 215);
    c.fillRect(340 + i * 215, 319, 197, 840);
  }
  c.restore();
  const mesh = new T.Mesh(
    new T.PlaneGeometry(14.8, 11.1),
    new T.MeshStandardMaterial({ map, roughness: 0.72 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.z = 0.29;
  mesh.receiveShadow = true;
  return mesh;
}

function stack(k: Kit, x: number, r: () => number) {
  const spines = ["#a88659", "#544538", "#b6a58a", "#334943", "#3d4040", "#995737", "#3d332a", "#6f7866"];
  k.box([x, 2.1, 0], [1.68, 4.2, 0.23], "#1e1914");
  for (const s of [-1, 1]) k.box([x + s * 0.81, 2.11, 0.22], [0.074, 4.22, 0.45], wood);
  for (let j = 0; j <= 7; j++) {
    const y = 0.86 + j * 0.468;
    k.box([x, y, 0.244], [1.62, 0.052, 0.44], wood);
    if (j === 7) break;
    k.box([x, y + 0.414, 0.34], [1.48, 0.018, 0.036], "#ffd591", undefined, 2);
    for (let dx = -0.72; dx < 0.66; ) {
      const w = 0.051 + r() * 0.082,
        h = 0.23 + r() * 0.157;
      k.box(
        [x + dx + w / 2, y + 0.024 + h / 2, 0.27],
        [w - 0.005, h, 0.24],
        spines[Math.floor(r() * spines.length)],
      );
      if (r() < 0.59) k.box([x + dx + w / 2, y + 0.025 + h * 0.71, 0.391], [w * 0.8, 0.012, 0.008], brass);
      dx += w;
    }
  }
  for (const s of [-1, 1]) {
    k.box([x + s * 0.391, 0.442, 0.29], [0.768, 0.79, 0.288], wood);
    k.box([x + s * 0.093, 0.62, 0.45], [0.025, 0.18, 0.04], brass);
  }
}

function pendant(k: Kit, x: number, y: number, z: number) {
  k.cyl([x, (5.6 + y) / 2, z], 0.012, 5.6 - y, metal, 0.012, 6);
  k.cyl([x, y + 0.14, z], 0.064, 0.24, brass, 0.077, 12, 1);
  k.cyl([x, y, z], 0.178, 0.16, "#263730", 0.43, 36);
  k.cyl([x, y - 0.087, z], 0.43, 0.019, brass, 0.43, 36, 1);
  k.cyl([x, y - 0.106, z], 0.404, 0.026, "#fff5d9", 0.4, 32, 2);
  k.ball([x, y - 0.122, z], [0.18, 0.074, 0.18], "#fff3d4", 2, 2);
  halo(k.group, [x, y - 0.21, z], 1.7, 0.7, "#ffc879", 0.27);
}

function library() {
  const k = new Kit(),
    r = seed(1959);
  k.box([0, 2.8, -0.165], [11.3, 5.6, 0.33], board);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) stack(k, side * (2.92 + i * 1.67), r);
    for (let i = 0; i < 4; i++) k.box([side * (1.71 + i * 0.091), 2.72, 0.133], [0.049, 5.44, 0.26], trim);
  }
  k.box([0, 2.7, 0.018], [3.29, 5.4, 0.085], "#aca38c");
  k.box([0, 0.42, 0.25], [3.28, 0.84, 0.5], wood);
  k.box([0, 0.865, 0.269], [3.38, 0.05, 0.56], trim);
  // Framed studies of an endgame in flat cut paper.
  const print = canvasMap(480, 600),
    c = print.image.getContext("2d")!;
  c.fillStyle = "#ebe0cc";
  c.fillRect(0, 0, 480, 600);
  c.fillStyle = "#b7653f";
  c.beginPath();
  c.arc(275, 217, 141, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#202e2c";
  c.font = "460px serif";
  c.textAlign = "center";
  c.fillText("♞", 235, 444, 405);
  c.font = "24px Georgia, serif";
  c.fillText("E K Z A    /    C H E S S", 240, 537);
  const art = new T.Mesh(
    new T.PlaneGeometry(1.47, 1.84),
    new T.MeshBasicMaterial({ map: print, color: "#d1c4b5" }),
  );
  art.position.set(0, 2.39, 0.104);
  k.group.add(art);
  k.box([0, 2.39, 0.077], [1.55, 1.92, 0.048], metal);
  k.box([0, 3.54, 0.18], [1.14, 0.056, 0.19], brass);
  halo(k.group, [0, 3.19, 0.25], 2.42, 1.45, "#ffd48b", 0.26);
  for (let i = -5; i <= 5; i++) k.box([i, 4.86, 0.091], [0.986, 1.33, 0.16], wood);
  return k.finish();
}

function clock(k: Kit) {
  k.cyl([0, 3.46, 5.31], 0.586, 0.105, brass, 0.586, 64, 1, [Math.PI / 2, 0, 0]);
  k.cyl([0, 3.46, 5.246], 0.553, 0.04, "#f1e7ce", 0.553, 64, 0, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.box([Math.sin(a) * 0.477, 3.46 + Math.cos(a) * 0.477, 5.22], [0.021, 0.067, 0.015], metal, [0, 0, -a]);
  }
  k.bar([0, 3.46, 5.206], [0.23, 3.622, 5.206], 0.022, metal);
  k.bar([0, 3.46, 5.206], [-0.37, 3.68, 5.206], 0.012, metal);
  k.ball([0, 3.46, 5.182], [0.036, 0.036, 0.012], brass, 1, 1);
}

export function pavilion() {
  const k = new Kit(),
    r = seed(1972);
  const wall = library(),
    opposite = wall.clone();
  wall.position.set(-7.23, 0, 0.28);
  wall.rotation.y = Math.PI / 2;
  opposite.position.set(7.23, 0, 0.28);
  opposite.rotation.y = -Math.PI / 2;
  k.group.add(lake(), limestone(), wall, opposite);
  // Six panes across the north elevation, open to the lake.
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.84;
    k.box([x, 2.76, -5.14], [0.086, 5.52, 0.144], metal);
    if (i % 2 !== 0) k.box([x, 2.78, -5.01], [0.123, 5.56, 0.156], wood);
  }
  for (const y of [0.15, 3.53, 5.22]) k.box([0, y, -5.14], [11.28, 0.082, 0.14], metal);
  k.box([0, 0.07, -5.14], [11.28, 0.14, 0.29], wood);
  k.box([0, -0.076, -5.8], [14.5, 0.15, 1.3], wood);
  for (let i = -16; i <= 16; i++) k.box([i * 0.41, -0.016, -5.8], [0.397, 0.03, 1.26], trim);
  for (const s of [-1, 1]) {
    const corner = new Kit();
    stack(corner, 0, r);
    corner.group.position.set(s * 6.37, 0, -5.22);
    k.group.add(corner.finish());
    k.box([s * 6.37, 4.87, -5.22], [1.68, 1.42, 0.25], wood);
  }
  k.box([0, 2.75, 5.71], [14.6, 5.5, 0.21], board);
  for (let i = -42; i <= 42; i++) k.box([i * 0.17, 2.75, 5.55], [0.13, 5.5, 0.163], i % 2 ? wood : "#78503b");
  k.box([0, 2.71, 5.447], [3.42, 5.42, 0.19], "#38423a");
  for (const s of [-1, 1]) {
    k.box([s * 0.674, 1.33, 5.31], [1.327, 2.66, 0.102], wood);
    k.box([s * 0.146, 1.28, 5.23], [0.054, 0.7, 0.066], brass);
    for (let i = 0; i < 3; i++) pendant(k, s * (2.83 + i * 1.44), 3.12 + (i % 2) * 0.35, 4.97);
  }
  clock(k);
  k.box([0, 5.66, 0.3], [14.62, 0.18, 11.24], board);
  for (let i = -18; i <= 18; i++) k.box([i * 0.39, 5.48, 0.3], [0.113, 0.23, 11.14], wood);
  for (const s of [-1, 1]) {
    k.box([s * 5.58, 2.76, -4.95], [0.28, 5.52, 0.5], wood);
    k.box([s * 5.58, 2.76, -4.675], [0.103, 5.52, 0.057], trim);
    pine(k, s);
    pendant(k, s * 3.94, 2.9, -4.38);
    pendant(k, s * 4.86, 3.16, -4.38);
  }
  const hall = k.finish();
  hall.traverse((o) => {
    o.castShadow = false;
  });
  return hall;
}
