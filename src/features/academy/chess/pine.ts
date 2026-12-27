import { Kit, halo, seed, type XYZ } from "../kit";

// A pruned pine in a low ceramic bowl. Each branch ends in a loose pad
// of foliage, with lighter new growth along its upper surface.
export function pine(k: Kit, side: number) {
  const random = seed(side + 113);
  const x = side * 4.68,
    z = -4.15;
  const bark = "#46322a";
  halo(k.group, [x, 0.009, z], 2.08, 1.3, "#1e120c", 0.8, true);
  k.box([x, 0.32, z], [0.74, 0.64, 0.65], "#393c34");
  k.box([x, 0.66, z], [0.79, 0.042, 0.7], "#675742");
  k.cyl([x, 0.768, z], 0.41, 0.2, "#293030", 0.289, 20);
  k.cyl([x, 0.866, z], 0.417, 0.044, "#495047", 0.417, 20);
  k.cyl([x, 0.893, z], 0.384, 0.023, "#32261c", 0.382, 20);
  const point = (u: number, y: number, d = 0): XYZ => [x - side * u, y, z + d];
  const trunk = [
    point(-0.04, 0.87),
    point(-0.15, 1.14),
    point(0.09, 1.38),
    point(0.04, 1.74),
    point(0.22, 2.01),
  ];
  for (let j = 0; j < trunk.length - 1; j++) {
    const radius = 0.093 - j * 0.019;
    k.bar(trunk[j], trunk[j + 1], radius, bark, radius - 0.019, 8);
  }
  for (const [joint, u, y, d, size] of [
    [1, -0.38, 1.36, -0.12, 0.34],
    [1, 0.62, 1.29, 0.07, 0.45],
    [2, 0.31, 1.58, 0.22, 0.28],
    [3, -0.24, 1.84, 0.01, 0.295],
    [3, 0.67, 1.794, -0.15, 0.36],
    [4, 0.26, 2.13, 0.052, 0.442],
  ]) {
    const elbow = point(u * 0.81, y - 0.176, d * 0.64);
    k.bar(trunk[joint], elbow, 0.039, bark, 0.024, 7);
    k.bar(elbow, point(u, y, d), 0.024, bark, 0.016, 7);
    for (let i = 0; i < 32; i++) {
      const a = 2.4 * i,
        r = Math.sqrt(i / 32) * size;
      const tint = random();
      const pos = point(u + r * Math.sin(a), y + 0.107 - r * 0.29 + tint * 0.07, d + r * 0.65 * Math.cos(a));
      const col = tint > 0.79 ? "#67744a" : tint > 0.53 ? "#495c3b" : tint > 0.24 ? "#314932" : "#23392b";
      k.ball(pos, [size * 0.39, 0.068 + random() * 0.056, size * 0.31], col, 0, 0, [0, a, 0.13]);
    }
  }
}
