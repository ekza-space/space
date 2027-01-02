// The same landscape for every visitor. Neither texture needs an asset request.
export function gardenRandom() {
  let seed = 173;
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// A placeholder on the display surface only. The paint editor always gets the real strokes.
export function paintMural(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  const random = gardenRandom();
  c.save();
  c.scale(canvas.width / 960, canvas.height / 540);
  const polygon = (color: string, ...xy: number[]) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
    c.closePath();
    c.fill();
  };
  const sea = 320;
  const sky = c.createLinearGradient(0, 0, 0, sea);
  sky.addColorStop(0, "#4287bb");
  sky.addColorStop(0.58, "#a9e3e1");
  sky.addColorStop(1, "#ffdaac");
  c.fillStyle = sky;
  c.fillRect(0, 0, 960, 540);
  c.fillStyle = "#fff4cb";
  c.beginPath();
  c.arc(657, 164, 80, 0, 2 * Math.PI);
  c.fill();
  for (let i = 0; i < 28; i++) {
    const x = random() * 960, y = 55 + random() * 206;
    polygon("#fff2d575", x, y, x + random() * 124, y - 5, x + random() * 252, y);
  }
  polygon("#8eb2bc", 0, 234, 224, 152, 310, 226, 431, 144, 514, 208, 632, 255, 776, 174, 960, 233, 960, sea, 0, sea);
  polygon("#fbe3c8", 373, 181, 431, 144, 480, 182, 422, 160, 406, 176, 401, 169);
  polygon("#517e99", 0, 115, 104, 85, 270, 202, 334, 217, 412, 277, 578, sea, 0, sea);
  polygon("#4f8d9d", 960, 155, 830, 207, 741, 286, 620, sea, 960, sea);
  polygon("#22647b", 0, 154, 180, 218, 237, 273, 426, sea, 0, sea);
  const water = c.createLinearGradient(0, sea, 0, 540);
  water.addColorStop(0, "#84dbd2");
  water.addColorStop(1, "#108296");
  c.fillStyle = water;
  c.fillRect(0, sea, 960, 220);
  for (let i = 0; i < 228; i++) {
    const x = random() * 960, y = sea + random() * 220;
    c.fillStyle = Math.abs(x - 640) < 70 ? "#ffe6b4" : i % 2 ? "#b9fff74d" : "#12698944";
    c.fillRect(x, y, random() * 65, random() * 3);
  }
  polygon("#ffefcd", 558, 294, 558, 396, 502, 396);
  polygon("#ff8659", 565, 331, 599, 396, 565, 396);
  polygon("#204466", 492, 403, 613, 403, 595, 416, 505, 416);
  polygon("#104763", 0, 344, 186, 398, 306, 492, 500, 540, 0, 540);
  polygon("#123c55", 960, 397, 763, 540, 960, 540);
  for (let i = 0; i < 35; i++) {
    const x = i < 23 ? random() * 310 : 825 + random() * 148;
    const edge = Math.min(x, 960 - x);
    const y = 382 + edge * 0.51, h = (315 - edge * 0.8) * (0.25 + 0.72 * random());
    for (let n = 0; n < 4; n++) {
      const w = h * (0.09 + n * 0.035), top = y - h + n * h * 0.22;
      polygon(i % 2 ? "#103859" : "#125764", x, top, x + w, top + h * 0.48, x - w, top + h * 0.48);
    }
  }
  for (const [x, y, size] of [[307, 87, 30], [377, 67, 17], [351, 114, 13]]) {
    polygon("#174369", x - size, y, x, y + size * 0.25, x + size, y - 6, x, y + size * 0.53);
  }
  c.restore();
}

// World x,z map to canvas x,y. Bake wood, edge trim and static shade once, outside the render loop.
export function deckCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  const random = gardenRandom();
  c.fillStyle = "#986042";
  c.fillRect(0, 0, 1024, 1024);
  const boards = ["#ecc090", "#e7b786", "#f3ca99", "#f1c493", "#edbc87"];
  for (let y = 0; y < 1024; y += 24) {
    for (let x = -Math.floor(random() * 244); x < 1024; x += 244) {
      c.fillStyle = boards[Math.floor(random() * boards.length)];
      c.fillRect(x, y, 243, 23);
      c.fillStyle = "#ffe4b4";
      c.fillRect(x, y, 243, 1);
      for (let n = 0; n < 15; n++) {
        c.fillStyle = n % 2 ? "#cc7b4221" : "#fff3c42b";
        c.fillRect(x + random() * 160, y + random() * 22, random() * 80, 1);
      }
    }
  }
  c.translate(512, 512);
  c.scale(1024 / 24, 1024 / 24);
  for (const [r, w, color] of [[11.66, 0.65, "#936444"], [11.65, 0.54, "#fee6bc"], [11.14, 0.04, "#a6754a"]] as const) {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.stroke();
  }
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, "#533449");
  shade.addColorStop(0.5, "#473953cf");
  shade.addColorStop(1, "#49345500");
  function shadow(x: number, z: number, width: number, length: number, alpha: number) {
    c.save();
    c.translate(x, z);
    c.scale(width, length);
    c.globalAlpha = alpha;
    c.fillStyle = shade;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  for (let i = -5; i <= 5; i++) shadow(i, -6.2, 1.65, 0.69, 0.48);
  for (const side of [-1, 1]) {
    shadow(9 * side, -6, 6, 4, 0.57);
    for (let n = 0; n < 130; n++) {
      shadow((5 + random() * 7) * side, -7 + random() * 9, 0.25 + random(), 0.25 + random() * 0.6, 0.13);
    }
  }
  return canvas;
}
