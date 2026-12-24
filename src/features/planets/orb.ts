import { planets } from "./model";

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fade = (n: number) => n * n * (3 - 2 * n);
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function hash(x: number, y: number) {
  const h = Math.imul(x, 337121) ^ Math.imul(y, 670993);
  const k = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = fade(x - i);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), fade(y - j));
}
function cloud(x: number, y: number) {
  return (
    0.54 * noise(x, y) +
    0.26 * noise(2.12 * x, 2.12 * y) +
    0.13 * noise(4.41 * x, 4.41 * y) +
    0.07 * noise(8.62 * x, 8.62 * y)
  );
}

// A deterministic sphere lit from the upper left. Evaluate it once when
// selecting a planet. No texture download or per-frame noise on phones.
export function orb(canvas: HTMLCanvasElement, id: number) {
  const [, deep, light, ice] = planets[id - 1];
  const colors = [deep, light, ice].map(rgb);
  const ctx = canvas.getContext("2d")!;
  canvas.width = 840;
  canvas.height = 600;
  ctx.translate(420, 300);
  ctx.rotate(-0.36 + (id % 4) * 0.054);
  const halo = ctx.createRadialGradient(0, 0, 185, 0, 0, 299);
  halo.addColorStop(0, "#" + deep + "cb");
  halo.addColorStop(0.35, "#" + deep + "46");
  halo.addColorStop(1, "#" + deep + "00");
  ctx.fillStyle = halo;
  ctx.fillRect(-450, -410, 900, 820);
  function rings(front: boolean) {
    for (let i = 0; i < 94; i++) {
      if ((i > 46 && i < 55) || (i > 80 && i < 85)) continue;
      const r = 301 + i;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.219, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
      ctx.strokeStyle = "#" + (i % 5 < 3 ? ice : light);
      ctx.globalAlpha = (0.23 + 0.68 * hash(id, i)) * (front ? 1 : 0.56) * (i > 69 ? 0.55 : 1);
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  rings(false);
  const radius = 224;
  const sphere = document.createElement("canvas");
  sphere.width = sphere.height = 2 * radius;
  const surface = sphere.getContext("2d")!;
  const buffer = surface.createImageData(2 * radius, 2 * radius);
  for (let j = 0; j < 2 * radius; j++)
    for (let i = 0; i < 2 * radius; i++) {
      const x = (i + 0.5 - radius) / radius;
      const y = (j + 0.5 - radius) / radius;
      const d = x * x + y * y;
      if (d > 1) continue;
      const z = Math.sqrt(1 - d);
      const u = Math.atan2(x, z) + id * 1.7;
      const v = Math.asin(y) + 0.17 * z;
      const swirl = cloud(u * 2.6, v * 5.8);
      const wisps = cloud(u * 4 + swirl, v * 24 + swirl * 4);
      const body = clamp(
        0.46 +
          0.26 * Math.sin(v * (12 + (id % 4)) + 6 * swirl) +
          (wisps - 0.5) * 1.5 +
          0.1 * Math.cos(v * 67 + 10 * swirl),
      );
      const lit = Math.max(0, -0.27 * x - 0.78 * y + 0.58 * z);
      const rim = Math.pow(1 - z, 3) * (0.34 + lit);
      const shine = 0.14 + 1.01 * Math.pow(lit, 0.68);
      const off = (j * 2 * radius + i) * 4;
      const grain = 6 * (hash(i, j) - 0.5);
      for (let k = 0; k < 3; k++) {
        const tone = mix(colors[0][k], colors[1][k], body);
        const value = mix(tone, colors[2][k], 0.8 * fade(clamp((body - 0.7) / 0.3)));
        buffer.data[off + k] = value * shine + rim * colors[2][k] + grain + (k === 2 ? 17 : 4);
      }
      buffer.data[off + 3] = 255;
    }
  surface.putImageData(buffer, 0, 0);
  ctx.drawImage(sphere, -radius, -radius);
  rings(true);
}
