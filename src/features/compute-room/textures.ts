import { CanvasTexture, SRGBColorSpace } from "three";
import { digits, type Metrics } from "./session";

type Pen = CanvasRenderingContext2D;
export function surface(w: number, h: number, paint: (c: Pen) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function rect(c: Pen, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function text(c: Pen, s: string, color: string, font: string, x: number, y: number) {
  c.fillStyle = color;
  c.font = font;
  c.fillText(s, x, y);
}
function glow(c: Pen, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function metal(c: Pen, x: number, y: number, w: number, h: number, a: string, b: string) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
}
export function display(c: Pen, m?: Metrics) {
  const amber = "#ffac4c",
    light = "#e7edee";
  rect(c, "#080e13", 0, 0, 1440, 720);
  glow(c, 120, 0, 820, "#32404788");
  for (let i = 0; i < 1440; i += 24) for (let y = 0; y < 720; y += 24) rect(c, "#7b8f9944", i, y, 1.8, 1.8);
  for (let i = 0; i < 4; i++) {
    rect(c, amber, 56 + i * 16, 50, 9, 38);
  }
  text(c, "EKZA    /    COMPUTE", light, "bold 34px monospace", 142, 82);
  rect(c, m ? "#93e4bd" : "#61686d", 1062, 63, 15, 15);
  text(c, m ? "NETWORK   LIVE" : "NO   SIGNAL", m ? "#a5e8ce" : "#8a949a", "30px monospace", 1102, 82);
  rect(c, "#4d5a5f", 55, 126, 1330, 2);
  const num = digits(m?.gpu);
  text(c, num, light, "500 " + (num.length > 3 ? 270 : num.length > 2 ? 348 : 445) + "px Arial", 38, 535);
  text(c, "GPU", amber, "bold 66px Arial", 610, 530);
  const slots = Math.max(1, Math.ceil((m?.gpu ?? 0) / 32));
  for (let i = 0; i < 32; i++) {
    const x = 871 + (i % 8) * 65,
      y = 194 + Math.floor(i / 8) * 89,
      lit = m && i * slots < m.gpu;
    if (lit) glow(c, x + 25, y + 36, 110, "#ffa04144");
    rect(c, lit ? amber : "#29343a", x, y, 49, 71);
    rect(c, lit ? "#fff0bc" : "#536169", x + 5, y + 5, 39, 3);
    for (let j = 0; j < 4; j++) rect(c, "#0a111542", x + 6, y + 44 + j * 5, 37, 2);
  }
  rect(c, "#4d5a5f", 55, 605, 1330, 2);
  text(c, "NODES   " + digits(m?.nodes), light, "32px monospace", 56, 674);
  text(c, "RUNNING   " + digits(m?.busy), light, "32px monospace", 513, 674);
  text(c, "QUEUE   " + digits(m?.waiting), light, "32px monospace", 1080, 674);
}
export function blades(variant: number) {
  return surface(512, 1536, (c) => {
    rect(c, "#04080a", 0, 0, 512, 1536);
    for (let j = 0; j < 16; j++) {
      const y = 96 * j;
      metal(c, 0, y, 512, 91, "#283138", "#0a0e13");
      rect(c, "#434c50", 0, y, 512, 2);
      for (const x of [6, 476]) {
        metal(c, x, y + 5, 30, 82, "#556269", "#161b21");
        for (const a of [16, 74]) {
          rect(c, "#090d11", x + 10, y + a, 10, 7);
          rect(c, "#64696c", x + 11, y + a + 6, 10, 2);
        }
      }
      for (let i = 0; i < 4; i++) {
        const x = 48 + i * 96;
        rect(c, "#04080b", x, y + 8, 92, 76);
        metal(c, x + 2, y + 10, 88, 69, "#1e2a31", "#12191e");
        for (let v = 0; v < 5; v++)
          for (let u = 0; u < 8; u++) rect(c, "#060a0d", x + 7 + u * 10, y + 16 + v * 9, 7, 6);
        rect(c, "#3d484e", x + 7, y + 65, 76, 3);
        rect(c, "#080d10", x + 7, y + 69, 76, 6);
        const on = (i * 17 + j * 7 + variant) % 13 < 3;
        rect(c, on ? "#94e4c2" : "#31484a", x + 10, y + 71, 10, 3);
      }
      metal(c, 436, y + 8, 30, 76, "#34404a", "#101519");
      const hot = (j * 31 + variant * 11) % 7 === 2;
      glow(c, 451, y + 24, 27, hot ? "#ffab4299" : "#7bbac955");
      rect(c, hot ? "#ffc265" : "#a8e0de", 444, y + 21, 13, 5);
      for (let i = 0; i < 3; i++) rect(c, "#0c1419", 442, y + 49 + i * 9, 18, 6);
    }
    // Perforated front door with reflected overhead lighting.
    for (let x = 0; x < 512; x += 8) rect(c, "#05070861", x, 0, 2, 1536);
    for (let y = 0; y < 1536; y += 8) rect(c, "#05070855", 0, y, 512, 2);
    metal(c, 0, 0, 512, 1536, "#67849824", "#04101759");
    glow(c, 220, 10, 500, "#b2c7d622");
    glow(c, 100, 1530, 365, "#e5893119");
  });
}
export function label(side: string, i: number) {
  return surface(512, 112, (c) => {
    metal(c, 0, 0, 512, 112, "#333e44", "#161d22");
    rect(c, "#10171a", 11, 12, 490, 88);
    text(c, side + " " + digits(i), "#dee4e5", "bold 60px monospace", 34, 78);
    rect(c, "#667276", 224, 30, 2, 53);
    for (let x = 258; x < 390; x += 6) rect(c, "#aebcbf", x, 31, 1 + ((x * 13) % 5), 30);
    text(c, "EKZ / CORE", "#738286", "18px monospace", 258, 85);
    rect(c, "#f8a84b", 440, 42, 30, 10);
    rect(c, "#536367", 440, 63, 30, 8);
  });
}
