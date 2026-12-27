import * as T from "three";
import { canvasMap, seed } from "../kit";

// A seamless panorama on the far shore. All layers share a common horizon,
// including the reflection, so the waterline stays level while orbiting.
export function lake() {
  const width = 4096,
    height = 1536,
    horizon = 780;
  const map = canvasMap(width, height);
  const c = map.image.getContext("2d")!;
  const random = seed(1935);
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#526d83");
  sky.addColorStop(0.52, "#98b6c4");
  sky.addColorStop(0.86, "#ffe2bb");
  sky.addColorStop(1, "#f7e6cb");
  c.fillStyle = sky;
  c.fillRect(0, 0, width, horizon);
  const sunX = width / 2 + 72,
    sunY = 643;
  const haze = c.createRadialGradient(sunX, sunY, 15, sunX, sunY, 285);
  haze.addColorStop(0, "#ffcc7def");
  haze.addColorStop(0.24, "#ffdfae91");
  haze.addColorStop(1, "#ffdda600");
  c.fillStyle = haze;
  c.fillRect(0, 0, width, horizon);
  c.beginPath();
  c.arc(sunX, sunY, 21, 0, Math.PI * 2);
  c.fillStyle = "#fffff8";
  c.fill();
  for (let i = 0; i < 115; i++) {
    const x = random() * width,
      y = 420 + random() * 260;
    const cloud = c.createRadialGradient(x, 0, 2, x, 0, 62);
    cloud.addColorStop(0, "#fff1d945");
    cloud.addColorStop(1, "#fff1d900");
    c.save();
    c.translate(0, y);
    c.scale(1, 0.025 + random() * 0.08);
    c.fillStyle = cloud;
    c.fillRect(x - 62, -62, 124, 124);
    c.restore();
  }

  function ridge(base: number, rough: number, col: string, shade: string, trees = false) {
    // Periodic midpoint displacement from broad peaks to scree.
    const line = new Float32Array(width + 1);
    for (let d = width / 8; d >= 1; d /= 2) {
      for (let x = 0; x < width; x += d) {
        if (d < width / 8 && x % (2 * d) === 0) continue;
        const mid = d === width / 8 ? 0 : (line[x - d] + line[x + d]) * 0.5;
        line[x] = mid + (random() - 0.5) * rough * (d / 256) ** 0.67;
      }
      line[width] = line[0];
    }
    const peak = (x: number) =>
      base +
      line[(x + width) % width] -
      (trees ? 0 : Math.min(1, Math.abs((x - width / 2) / 365)) * (760 - base) * 0.63);
    for (let x = 0; x < width; x++) {
      const y = peak(x),
        edge = peak(x - 4) - y;
      c.fillStyle = col;
      c.fillRect(x, y, 1, horizon - y);
      if (trees) {
        const h = 3 + random() * 12;
        c.fillStyle = shade;
        c.beginPath();
        c.moveTo(x - 2, y + 2);
        c.lineTo(x, y - h);
        c.lineTo(x + 2, y + 2);
        c.fill();
      } else if (edge < 0) {
        c.fillStyle = shade;
        c.globalAlpha = Math.min(0.57, -edge * 0.18);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 1.5, y);
        c.lineTo(x + random() * 5 + 19, y + 40 + random() * 42);
        c.fill();
        c.globalAlpha = 1;
      }
    }
  }
  ridge(704, 118, "#aca59a", "#ffe4bf");
  ridge(719, 80, "#768187", "#d5c6b5");
  ridge(743, 51, "#485e62", "#bcb9a0");
  ridge(769, 17, "#354f50", "#384e49", true);
  const mist = c.createLinearGradient(0, 703, 0, horizon);
  mist.addColorStop(0, "#ffcf9700");
  mist.addColorStop(0.71, "#fbd99d32");
  mist.addColorStop(1, "#eae6d21c");
  c.fillStyle = mist;
  c.fillRect(0, 703, width, 77);
  c.fillStyle = haze;
  c.globalAlpha = 0.29;
  c.fillRect(0, 0, width, horizon);
  c.globalAlpha = 1;
  // Mirror the distant shore in short rippled strips without sampling the
  // destination canvas while it is being drawn.
  const source = document.createElement("canvas");
  source.width = width;
  source.height = horizon;
  source.getContext("2d")!.drawImage(map.image, 0, 0);
  for (let y = horizon; y < height; y++) {
    const d = y - horizon;
    c.drawImage(
      source,
      0,
      horizon - 1 - Math.floor(d * 0.71 + random() * Math.min(16, d * 0.25)),
      width,
      1,
      0,
      y,
      width,
      1,
    );
    c.fillStyle = "rgba(64,101,108," + Math.min(0.87, 0.15 + d / 460) + ")";
    c.fillRect(0, y, width, 1);
    c.fillStyle = "#ffefd247";
    for (let i = 0; i < 7; i++) c.fillRect(random() * width, y, 2 + random() * 36, 0.6);
    c.fillStyle = "#ffefd790";
    c.fillRect(sunX + (random() - 0.5) * (28 + d * 0.45), y, random() * 14, 0.8);
  }
  for (let i = 0; i < 11; i++) {
    const x = width / 2 - 162 + random() * 86,
      y = 642 + random() * 31;
    c.strokeStyle = "#394340";
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(x - 4, y - 2);
    c.lineTo(x, y);
    c.lineTo(x + 4, y - 1.6);
    c.stroke();
  }
  // Facing the inside of a cylinder reverses U. Put the middle of the
  // painting directly behind the club's main window.
  const mesh = new T.Mesh(
    new T.CylinderGeometry(23, 23, 54, 96, 1, true),
    new T.MeshBasicMaterial({ map, side: T.BackSide, toneMapped: false }),
  );
  mesh.position.y = 0.54;
  return mesh;
}
