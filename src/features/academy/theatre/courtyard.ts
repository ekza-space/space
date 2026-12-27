import * as T from "three";
import { canvasMap, seed } from "../kit";

// A continuous view behind all the mullions. The far quadrangle and nearer
// autumn foliage sit at different depths so the view shifts with the camera.
function landscape(foliage: boolean) {
  const map = canvasMap(2048, 768);
  const c = map.image.getContext("2d") as CanvasRenderingContext2D;
  const rand = seed(foliage ? 721 : 911);
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function roof(x: number, y: number, w: number, h: number) {
    c.fillStyle = "#84928b";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w * 0.17, y - h);
    c.lineTo(x + w * 0.83, y - h);
    c.lineTo(x + w, y);
    c.fill();
    rect(x, y, w, 5, "#ebdabc");
  }
  function windows(x: number, y: number, count: number, pitch: number) {
    for (let i = 0; i < count; i++) {
      const left = x + pitch * i;
      rect(left - 3, y - 3, 19, 37, "#f7e7c7");
      rect(left, y, 13, 31, "#84949a");
      rect(left + 6, y, 1, 31, "#eadcbb");
      rect(left, y + 11, 13, 2, "#eadcbb");
      rect(left - 5, y + 32, 23, 3, "#b6a992");
    }
  }
  if (!foliage) {
    const sky = c.createLinearGradient(0, 0, 0, 513);
    sky.addColorStop(0, "#78aacf");
    sky.addColorStop(0.55, "#bedbe3");
    sky.addColorStop(0.84, "#fff9df");
    sky.addColorStop(1, "#fdeacf");
    c.fillStyle = sky;
    c.fillRect(0, 0, 2048, 768);
    for (let i = 0; i < 30; i++) {
      const x = rand() * 2048,
        y = rand() * 345;
      for (let j = 0; j < 20; j++) {
        c.fillStyle = "#fffef30e";
        c.beginPath();
        c.ellipse(x + rand() * 200, y + rand() * 18, 40 + rand() * 112, rand() * 17, 0, 0, 2 * Math.PI);
        c.fill();
      }
    }
    for (let i = 0; i < 12; i++) {
      const x = i * 180 - 16,
        y = 403 + rand() * 43;
      rect(x, y, 180, 302, "#e4cbab");
      rect(x, y + 5, 175, 9, "#bcab93");
      rect(x + 19, y - 61, 15, 51, "#c4b296");
      roof(x - 4, y, 188, 42);
      for (let j = 0; j < 3; j++) windows(x + 17, y + 20 + j * 57, 5, 33);
    }
    for (const x of [214, 534, 785, 1270, 1519, 1850]) {
      const y = 344 + rand() * 34;
      rect(x - 35, y, 70, 230, "#ead3b1");
      rect(x - 35, y, 17, 230, "#c5b293");
      for (const h of [0, 69, 116, 169]) rect(x - 41, y + h, 82, 6, "#fff2d6");
      windows(x - 20, y + 19, 2, 27);
      for (const s of [-1, 1]) {
        rect(x + 32 * s - 5, y - 23, 10, 140, "#fbeac8");
        rect(x + 32 * s - 2, y - 46, 4, 36, "#9f937a");
      }
      roof(x - 29, y, 58, 77);
      rect(x - 1, y - 94, 2, 26, "#988770");
    }
    rect(0, 345, 2048, 420, "#fff9de36");
  } else {
    // Layer lit clusters over a shaded crown rather than a flat green strip.
    const tree = (x: number, y: number, r: number) => {
      const autumn = rand() < 0.36;
      const tones = autumn
        ? ["#926f39", "#b9943b", "#daac48", "#f3cb66", "#ffe185"]
        : ["#526a48", "#76884a", "#96a456", "#bcc86c", "#d7dd8e"];
      rect(x - r * 0.046, y, r * 0.092, 320, "#72644b");
      for (let i = 0; i < 72; i++) {
        const a = rand() * Math.PI * 2,
          t = Math.sqrt(rand()) * r;
        const u = x + Math.sin(a) * t,
          v = y + Math.cos(a) * t * 1.25;
        const radius = r * (0.14 + rand() * 0.23);
        const shade = Math.min(3, Math.max(0, Math.floor(1.3 + (y - v) / r + ((x - u) / r) * 0.6 + rand())));
        for (let j = 0; j < 16; j++) {
          const dx = rand() * 2 - 1,
            dy = rand() * 2 - 1;
          if (dx * dx + dy * dy > 1) continue;
          c.fillStyle = tones[shade + (dy + dx < -0.45 ? 1 : 0)];
          c.beginPath();
          c.arc(u + dx * radius, v + dy * radius, radius * (0.23 + rand() * 0.23), 0, Math.PI * 2);
          c.fill();
        }
      }
    };
    for (let i = 0; i < 28; i++) tree(i * 76, 564 + rand() * 55, 76 + rand() * 45);
    for (const x of [160, 385, 748, 1204, 1510, 1810]) tree(x, 513 + rand() * 42, 97 + rand() * 51);
    c.globalCompositeOperation = "source-atop";
    rect(0, 0, 2048, 768, "#fff4c937");
  }
  map.needsUpdate = true;
  return map;
}

export function courtyard(root: T.Group) {
  for (const near of [false, true]) {
    const map = landscape(near);
    const panel = new T.Mesh(
      new T.PlaneGeometry(34, 12.75),
      new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: near, toneMapped: false }),
    );
    panel.position.set(0, 4.32, near ? -5.75 : -8.5);
    root.add(panel);
  }
}
