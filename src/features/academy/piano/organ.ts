import { Kit } from "../kit";

const oak = "#865134",
  trim = "#bf8550",
  dark = "#442116",
  brass = "#edbd70";
// Five bays. The crowns step around the central tower, with a separate rank
// of tapered feet under each row of speaking pipes.
export function organ(k: Kit) {
  const band = (x: number, y: number, w: number, h: number, z: number, col: string) =>
    k.box([x, y, z], [w, h, 0.22], col);
  k.box([0, 2.1, -7.12], [5.48, 4.2, 0.72], dark);
  for (let i = -2; i <= 2; i++) {
    const tower = i % 2 === 0;
    const x = i * 1.04,
      top = i === 0 ? 5.82 : tower ? 4.98 : 4.22;
    const width = tower ? 1.18 : 0.86;
    const face = tower ? -6.34 : -6.57;
    const base = tower ? 1.75 : 1.55;
    k.box([x, top / 2, -6.94], [width, top, 0.64], "#321d16");
    k.box([x, base / 2, face - 0.18], [width, base, 0.31], oak);
    k.box([x, 0.92, face], [width * 0.67, 1.08, 0.06], trim);
    k.box([x, 0.92, face + 0.02], [width * 0.61, 1.02, 0.06], dark);
    k.box([x, 0.92, face + 0.04], [width * 0.54, 0.96, 0.06], oak);
    // Brass spandrels echo the slope of each pipe rank.
    for (const s of [-1, 1]) {
      if (tower)
        k.bar(
          [x + s * 0.52, top - 0.99, face + 0.15],
          [x + s * 0.06, top - 0.205, face + 0.15],
          0.027,
          brass,
        );
    }
    if (!tower)
      k.bar(
        [x - Math.sign(x) * 0.394, top - 1.42, face + 0.086],
        [x + Math.sign(x) * 0.394, top - 0.22, face + 0.086],
        0.028,
        brass,
      );
    const count = tower ? 9 : 11;
    const gap = (width - 0.13) / count;
    for (let j = 0; j < count; j++) {
      const t = j - (count - 1) / 2;
      const h = top - base - 0.26 - (tower ? 0.15 * Math.abs(t) : 0.12 * (5 - t * Math.sign(x)));
      const px = x + t * gap,
        r = gap * 0.48,
        z = face + (tower ? 0.175 - 0.01 * t * t : 0);
      k.cyl([px, base + 0.24, z], r, 0.48, "#d4ac7d", 0.012, 8, 1);
      k.cyl([px, base + 0.48 + (h - 0.48) / 2, z], r, h - 0.48, "#ded5c7", r, 12, 1);
      k.box([px, base + 0.49, z + r * 0.91], [r * 1.18, 0.047, 0.012], "#352014");
      k.box([px, base + 0.54, z + r * 0.94], [r * 1.18, 0.026, 0.014], brass);
      k.cyl([px, base + h, z], r * 1.04, 0.046, brass, r * 1.04, 10, 1);
    }
    for (const s of [-1, 1]) {
      const edge = x + s * (width / 2 - 0.022);
      k.box([edge, top / 2, face + 0.06], [0.093, top, 0.19], oak);
      k.box([edge, top / 2, face + 0.163], [0.025, top, 0.02], trim);
      if (tower) {
        k.cyl([edge, top + 0.23, face], 0.038, 0.3, trim, 0.085);
        k.ball([edge, top + 0.38, face], [0.07, 0.11, 0.07], brass, 0, 1);
        k.bar([x, top + 0.26, face], [edge, top + 0.07, face], 0.075, trim);
      }
    }
    for (const y of [0.22, base - 0.12, top - 0.12]) {
      band(x, y, width + 0.06, 0.17, face + 0.1, oak);
      band(x, y + 0.08, width + 0.12, 0.046, face + 0.16, brass);
      band(x, y - 0.09, width + 0.06, 0.04, face + 0.13, trim);
    }
    if (tower) {
      k.ring([x, 0.92, face + 0.08], 0.19, 0.018, brass);
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        k.ball(
          [x + Math.sin(a) * 0.1, 0.92 + Math.cos(a) * 0.1, face + 0.083],
          [0.028, 0.06, 0.02],
          trim,
          0,
          1,
          [0, 0, -a],
        );
      }
    }
    if (tower) k.ball([x, top + 0.14, face + 0.08], [0.14, 0.135, 0.062], brass, 1, 1);
  }
  k.box([0, 0.17, -6.62], [6.36, 0.34, 1.78], dark);
  k.box([0, 0.337, -6.62], [6.4, 0.046, 1.8], trim);
  k.box([0, 0.083, -6.2], [6.74, 0.166, 1.6], oak);
  k.box([0, 0.16, -6.2], [6.76, 0.03, 1.64], trim);
}
