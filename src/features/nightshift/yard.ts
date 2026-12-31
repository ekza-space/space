import { tr } from "../../i18n";
import * as T from "three";
import { Kit, canvas, half, haze, patina, random } from "./kit";
import { blocks, relay, type Block } from "./layout";
import { distanceToWin } from "./session";
import { skyline, sunset } from "./sky";

const yellow = 0xf0ac36,
  dark = 0x252a2c,
  trim = 0x717474,
  ivory = 0xdcd7c1;
function quay() {
  const surface = patina(true);

  const detail = canvas(2048, 2048, (c) => {
    const rand = random();
    c.fillStyle = "#9ea2a4";
    c.fillRect(0, 0, 2048, 2048);
    c.translate(1024, 1024);
    c.scale(2048 / 48, 2048 / 48);
    // Expansion joints, patches, drainage grilles, worn service lane markings.
    for (let x = -20; x < 24; x += 4) {
      for (let z = -24; z < 24; z += 4) {
        c.fillStyle = rand() > 0.5 ? "#d5ceb712" : "#2a354016";
        c.fillRect(x, z, 4, 4);
        c.strokeStyle = "#1a1a2099";
        c.lineWidth = 0.024;
        c.strokeRect(x, z, 4, 4);
      }
    }
    c.fillStyle = "#ffbc43";
    for (const i of [-1, 1]) {
      c.fillRect(i * 2.12, -22, 0.104, 44);
      c.fillRect(11.94, -8, 0.15, 28);
      c.fillRect(-8.83, -15, 0.13, 35);
      for (let z = -22; z < 24; z += 4) c.fillRect(i * 2.12, z, i * 0.75, 0.12);
      for (let z = -18; z <= 18; z += 6) {
        c.save();
        c.translate(i * 3.2, z);
        c.fillStyle = "#35363a";
        c.fillRect(-0.22, -0.6, 0.44, 1.2);
        c.fillStyle = "#171819";
        for (let j = 0; j < 13; j++) c.fillRect(-0.18, -0.52 + j * 0.083, 0.36, 0.045);
        c.restore();
      }
    }
    c.fillStyle = "#ddd5bf";
    c.textAlign = "center";
    c.font = "900 1.3px Arial";
    c.fillText("09", 0, 15.6);
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      c.moveTo(-0.58, 14 - j * 0.37);
      c.lineTo(0, 13.69 - j * 0.37);
      c.lineTo(0.58, 14 - j * 0.37);
      c.lineWidth = 0.144;
      c.strokeStyle = "#ffbc43";
      c.stroke();
    }
    for (let i = 0; i < 72; i++) {
      c.save();
      c.translate(rand() * 44 - 22, rand() * 44 - 22);
      c.rotate((rand() - 0.5) * 0.68);
      c.fillStyle = "#17171b14";
      for (let j = 0; j < 18; j++) c.fillRect(rand() * 0.34, rand() * 2, rand() * 0.078, rand() * 5);
      c.restore();
    }
    for (let i = 0; i < 18000; i++) {
      c.fillStyle = i % 2 ? "#23263745" : "#6f605653";
      c.fillRect(rand() * 48 - 24, rand() * 48 - 24, rand() * 0.16, rand() * 0.054);
    }
    for (const { x, z, w, d } of blocks) {
      c.fillStyle = "#13142036";
      for (let j = 0; j < 7; j++) {
        const e = 0.02 + j * j * 0.019;
        c.fillRect(x - w / 2 - e, z - d / 2 - e, w + e * 2, d + e * 2);
      }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = 0.81;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) c.drawImage(surface.image, i * 256, j * 256, 256, 256);
  });
  surface.dispose();
  const floor = new T.Mesh(new T.PlaneGeometry(48, 48), new T.MeshLambertMaterial({ map: detail }));
  floor.rotation.x = -half;
  floor.receiveShadow = true;
  return floor;
}

function stencil(root: T.Group) {
  const labels = new Map<string, T.MeshBasicMaterial>();
  return (name: string, x: number, y: number, z: number, w: number, angle = 0) => {
    let mat = labels.get(name);
    if (!mat) {
      const map = canvas(512, 160, (c) => {
        c.fillStyle = "#ffefd2";
        c.textAlign = "center";
        c.font = "900 110px Arial";
        c.fillText(name, 256, 109, 485);
        c.fillRect(22, 131, 468, 4);
        const rand = random();
        for (let i = 0; i < 1700; i++) c.clearRect(rand() * 512, rand() * 160, rand() * 4, rand() * 5);
      });
      mat = new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.78, depthWrite: false });
      labels.set(name, mat);
    }
    const sign = new T.Mesh(new T.PlaneGeometry(w, (w * 160) / 512), mat);
    sign.position.set(x, y, z);
    sign.rotation.y = angle;
    root.add(sign);
  };
}
type Mark = ReturnType<typeof stencil>;
function cargo(k: Kit, mark: Mark, b: Block) {
  const { x, w, z, d, color } = b;
  const across = w > d,
    len = Math.max(w, d),
    span = Math.min(w, d);
  for (let y = 0; y < b.h; y += 3.2) {
    function part(u: number, v: number, t: number, l: number, h: number, s: number, c: number) {
      k.box(x + (across ? u : t), v + y, z + (across ? t : u), across ? l : s, h, across ? s : l, c);
    }
    part(0, 1.6, 0, len - 0.095, 3.17, span - 0.125, color);
    for (const i of [-1, 1]) {
      const outer = i * (span * 0.5 - 0.05),
        end = i * (len * 0.5 - 0.05);
      for (let a = -len / 2 + 0.28; a < len / 2 - 0.19; a += 0.307)
        part(a, 1.61, outer, 0.132, 2.92, 0.09, color);
      for (const v of [0.12, 3.12]) {
        part(0, v, outer, len, 0.16, 0.145, color);
        part(end, v, 0, 0.12, 0.15, span, color);
      }
      for (const j of [-1, 1]) {
        part(end, 1.6, j * (span * 0.5 - 0.07), 0.16, 3.16, 0.14, dark);
        part(end, 1.6, j * span * 0.227, 0.1, 2.88, span * 0.44, color);
        for (const v of [0.35, 0.55, 1.6, 2.7, 2.9])
          part(end + i * 0.055, v, j * span * 0.23, 0.07, 0.067, span * 0.4, color);
        for (const a of [0.26, 1.11]) {
          part(end + i * 0.11, 1.6, j * a, 0.07, 2.94, 0.047, trim);
          for (const v of [0.3, 1.12, 2.82]) part(end + i * 0.136, v, j * a, 0.09, 0.09, 0.082, dark);
          part(end + i * 0.17, 1.12, j * (a - 0.16), 0.07, 0.05, 0.36, ivory);
        }
        part(end + i * 0.088, 0.78, j * 0.66, 0.02, 0.21, 0.34, yellow);
        part(end + i * 0.11, 2.16, j * 0.66, 0.015, 0.23, 0.44, ivory);
        for (let v = 0; v < 4; v++)
          part(end + i * 0.135, 2.1 + v * 0.045, j * 0.66, 0.015, 0.019, 0.39, dark);
      }
      const out = i * (span * 0.5 + 0.02);
      mark(
        y ? "N° 09" : b.color === 0x324958 ? "04" : b.color === 0xac4932 ? "E A S T" : "TIDAL",
        x + (across && b.color === 0x324958 ? 2.05 : across ? 0 : out),
        y + 1.76,
        z + (across ? out : 0),
        len * (b.color === 0x324958 ? 0.27 : 0.58),
        across ? (i > 0 ? 0 : Math.PI) : i * half,
      );
    }
  }
}
function cases(k: Kit, b: Block) {
  const { x, w, z, d, h } = b;
  k.box(x, h * 0.5, z, w - 0.09, h - 0.15, d - 0.09, b.color);
  for (const s of [-1, 1]) {
    const X = x + s * (w * 0.5 - 0.062),
      Z = z + s * (d * 0.5 - 0.062);
    for (const i of [-1, 1]) {
      k.box(X, h / 2, z + i * (d * 0.5 - 0.062), 0.12, h, 0.12, dark);
      k.box(x + s * w * 0.31, h / 2, z, 0.07, h + 0.01, d + 0.01, dark);
      k.box(x + s * w * 0.31, h * 0.51, z + i * 0.5 * d, 0.125, 0.128, 0.064, trim);
    }
    for (const y of [0.105, h - 0.1]) {
      k.box(X, y, z, 0.125, 0.15, d, dark);
      k.box(x, y, Z, w, 0.15, 0.125, dark);
    }
    for (let j = 0; j < 5; j++) k.box(x, 0.24 + (j * (h - 0.4)) / 5, Z, w - 0.16, 0.025, 0.07, 0x404035);
    k.box(x, h * 0.64, Z, 0.48, 0.21, 0.064, ivory);
    for (let j = 0; j < 13; j++)
      k.box(x - 0.183 + j * 0.029, h * 0.64, Z, 0.012 + (j % 3) * 0.005, 0.136, 0.068, dark);
    k.box(X, h * 0.64, z, 0.078, 0.18, 0.42, yellow);
  }
}

function warehouse(k: Kit, glow: Kit, mark: Mark, b: Block) {
  const { x, z, d, w, h } = b;
  k.box(x, h / 2, z, w, h, d, b.color);
  for (let j = -d / 2; j < d / 2; j += 0.265) k.box(x, h * 0.53, z + j, w + 0.09, h * 0.92, 0.07, b.color);
  for (let j = -w / 2; j < w / 2; j += 0.265) k.box(x + j, h * 0.53, z, 0.07, h * 0.92, d + 0.09, b.color);
  k.box(x, 1, z, w + 0.18, 2, d + 0.18, 0x3f4a52);
  k.box(x, h, z, w + 0.77, 0.34, d + 0.77, dark);
  k.box(x, h - 0.61, z, w + 0.22, 0.28, d + 0.22, 0xd07235);
  mark(tr("PIER 09"), x, h - 2, z + d / 2 + 0.12, w * 0.8);
  for (const side of [-1, 1]) {
    const X = x + side * (w / 2 + 0.1);
    for (let j = z - d / 2 + 0.24; j < z + d / 2; j += 2) {
      k.box(X, h - 2.2, j, 0.12, 2.28, 0.13, dark);
      k.box(X, h - 2.2, j + 0.93, 0.09, 1.97, 1.77, 0x3c4b56);
      if ((j - z + d / 2) % 8 < 2)
        glow.box(X + side * 0.055, h - 2.72, j + 0.93, 0.017, 0.85, 1.68, 0xdc9151);
      for (let a = 0; a < 3; a++) k.box(X, h - 3.19 + a * 0.995, j + 0.97, 0.14, 0.075, 2, dark);
    }
    for (let j = z - d / 2 + 4; j < z + d / 2 - 1; j += 8) {
      k.box(X, 2.35, j, 0.29, 4.7, 5.5, dark);
      for (let a = 0; a < 22; a++) k.box(X + side * 0.16, a * 0.195 + 0.1, j, 0.11, 0.18, 4.87, 0x535b62);
      for (const i of [-1, 1]) {
        k.box(X + side * 0.22, 1.15, j + 2.6 * i, 0.23, 2.3, 0.29, yellow);
        for (let a = 0; a < 5; a++)
          k.box(X + side * 0.22, a * 0.47 + 0.3, j + 2.6 * i, 0.25, 0.23, 0.31, dark);
      }
      k.box(X, 5, j, 0.82, 0.24, 2.4, dark);
      glow.box(X + side * 0.42, 4.98, j, 0.05, 0.125, 2.12, 0xffdc93);
    }
  }
}

export function yard() {
  const k = new Kit(),
    lit = new Kit(),
    root = new T.Group(),
    mark = stencil(root);
  root.add(quay(), sunset(), skyline());
  const shine = haze();
  for (const b of blocks) {
    const { x, z, w, d, h, color } = b;
    if (b.kind === "container") cargo(k, mark, b);
    else if (b.kind === "crate") cases(k, b);
    else if (b.kind === "shed") warehouse(k, lit, mark, b);
    else if (b.kind === "pier") {
      k.box(x, h * 0.5, z, w, h, d, color);
      k.box(x, h, z, w + 0.06, 0.1, d + 0.06, dark);
      for (let i = -Math.max(w, d) / 2; i < Math.max(w, d) / 2; i += 3.5) {
        const X = w > d ? x + i : x,
          Z = w > d ? z : z + i;
        k.box(X, 1.59, Z, 0.086, 0.98, 0.086, dark);
        k.box(X, 2.07, Z, w > d ? 7 : 0.05, 0.054, w > d ? 0.05 : 7, dark);
        k.box(X, 1.65, Z, w > d ? 7 : 0.05, 0.054, w > d ? 0.05 : 7, dark);
      }
    } else {
      k.box(x, h * 0.5, z, w, h, d, color);
      k.box(x, 1.64, z, 0.84, 0.7, 1.1, dark);
      for (let i = 0; i < 5; i++)
        lit.box(x - 0.32, 1.46 + i * 0.089, z + 0.56, 0.5 - i * 0.045, 0.036, 0.014, 0xffb420);
      k.cylinder(x, 3, z, 0.07, 1.5, dark);
      lit.cylinder(x, 3.72, z, 0.15, 0.26, 0xff8c10);
      root.add(shine(x, 3.72, z + 0.15, 2.5, 2.5, 1), shine(x, 1.69, z + 0.65, 2.3, 1.5, 0.52));
    }
  }
  for (const [x, z] of [
    [-10, 19],
    [-9, -11],
    [12, -14],
    [12, 21],
  ]) {
    root.add(shine(x, 11.5, z + 0.18, 7, 5, 0.41));
    k.cylinder(x, 5.75, z, 0.145, 11.5, trim, 0, 9, 0.092);
    k.box(x, 11.5, z, 2.7, 1.13, 0.28, dark);
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 2; j++) lit.box(x + i * 0.51, 11.24 + j * 0.53, z, 0.412, 0.4, 0.31, 0xffdda5);
  }
  lit.ring(relay.x, 0.025, relay.z, distanceToWin - 0.03, 0.036, 0xffbe20, half);
  const steel = k.mesh(
    new T.MeshPhongMaterial({ map: patina(), vertexColors: true, specular: 0x272421, shininess: 14 }),
  );
  const lamps = lit.mesh(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  lamps.castShadow = false;
  root.add(steel, lamps);
  return root;
}
