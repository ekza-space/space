import { caps, crown, full, need, patches, regrow, type ForestSession } from "./session";
import { woodland } from "./trees";
import { bridgeHalf, bridgeWidth, edge, gate, ground, riverZ, shore, trail, type Place } from "./valley";

const density = 3;
// Nominal pixels, independent of the CSS size or canvas pixel ratio.
const radius = 80;
const scale = radius / 27;
type Pen = CanvasRenderingContext2D;

function dot(c: Pen, x: number, z: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, z, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

// Bake the same terrain, trails, trees and bridge once. The small moving
// chart then needs just a rotated crop and the current navigation marks.
export function drawValley() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2 * edge * density;
  const c = canvas.getContext("2d")!;
  const image = c.createImageData(canvas.width, canvas.height);
  const colors = [0x208894, 0x57cdbe, 0xfad58b, 0xe5b374, 0x84bc69, 0x6ea963, 0x599961, 0x99b773, 0xd3c18a];
  for (let j = 0; j < canvas.height; j++)
    for (let i = 0; i < canvas.width; i++) {
      const x = (i + 0.5) / density - edge,
        z = (j + 0.5) / density - edge;
      const d = shore(x, z),
        h = ground(x, z),
        path = trail(x, z);
      const wet = d < -1.35 ? 0 : d < 0 ? 1 : 2;
      const land = h > 20 ? 8 : h > 10 ? 7 : h > 4 ? 6 : 5;
      const color = colors[d < 0.58 ? wet : path < 1.22 ? 3 : path < 2 ? 4 : land];
      const index = (j * canvas.width + i) * 4;
      image.data[index] = color >> 16;
      image.data[index + 1] = (color >> 8) & 255;
      image.data[index + 2] = color & 255;
      image.data[index + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  c.scale(density, density);
  c.translate(edge, edge);
  for (const { x, z, size, species } of woodland()) {
    const r = size * (species < 3 ? 2.65 : 2);
    dot(c, x + 0.38, z + 0.65, r, "#285a4b");
    dot(c, x, z, r, species < 3 ? "#33815c" : "#216854");
    dot(c, x - 0.28, z - 0.38, r * 0.7, species < 3 ? "#60a958" : "#39805a");
  }
  c.fillStyle = "#6b453c";
  c.fillRect(-bridgeWidth, riverZ - bridgeHalf, 2 * bridgeWidth, bridgeHalf * 2);
  c.fillStyle = "#ffc781";
  for (let i = -bridgeHalf; i < bridgeHalf; i++)
    c.fillRect(-bridgeWidth + 0.38, riverZ + i, 2 * bridgeWidth - 0.76, 0.82);
  return canvas;
}

export function drawMap(c: Pen, land: HTMLCanvasElement, session: ForestSession, now: number) {
  const { x, z, yaw, target } = session;
  const view = session.snapshot();
  const k = c.canvas.width / (radius * 2);
  c.setTransform(k, 0, 0, k, radius * k, radius * k);
  c.fillStyle = "#133b37";
  c.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  c.save();
  c.rotate(yaw);
  c.scale(scale, scale);
  c.drawImage(land, -edge - x, -edge - z, edge * 2, edge * 2);
  c.restore();

  // Forward is up. Keep the exit and the active objective on the rim when
  // beyond the crop, and separate nearby icons from the player arrow.
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  function marker(p: Place, r: number, pinned: boolean) {
    const dx = (p.x - x) * scale,
      dz = (p.z - z) * scale;
    const d = Math.hypot(dx, dz);
    if (!pinned && (d > radius - r || d < 12)) return false;
    const stretch = Math.max(11 + r, Math.min(d, radius - r - 3)) / (d || 1);
    c.save();
    c.translate((dx * cos - dz * sin) * stretch, (dx * sin + dz * cos) * stretch);
    return true;
  }

  if (!view.won) {
    const ready = full(view);
    for (const patch of patches) {
      const { kind, id } = patch;
      if (kind === 3 ? !ready : view.basket[kind] === need) continue;
      if (view.picked[id] && now - view.picked[id] < regrow) continue;
      const focus = patch === target;
      if (!marker(patch, focus ? 8 : 4, focus)) continue;
      if (focus) dot(c, 0, 0, 8, "#ffdf74");
      dot(c, 0, 0, focus ? 6.4 : 4.6, "#153636");
      dot(c, 0, 0, focus ? 4.8 : 3.25, caps[kind].color);
      if (patch === crown) {
        c.fillStyle = "#693c23";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "bold 10px system-ui";
        c.fillText("★", 0, 0);
      } else dot(c, -1, -1, 1.1, "white");
      c.restore();
    }
  }
  marker(gate, 10, true);
  dot(c, 0, 0, 10, "#321956");
  dot(c, 0, 0, 8.4, "#a662ff");
  c.strokeStyle = "#fff4cf";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 4, Math.PI, 0);
  c.lineTo(4, 4);
  c.lineTo(-4, 4);
  c.closePath();
  c.stroke();
  c.restore();

  c.fillStyle = "#fffade";
  c.strokeStyle = "#123537";
  c.lineWidth = 2.6;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(0, -10);
  c.lineTo(7, 7);
  c.lineTo(0, 4);
  c.lineTo(-7, 7);
  c.closePath();
  c.stroke();
  c.fill();
}
