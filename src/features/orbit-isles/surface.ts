import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { cell, center, index, materials, UNIT, type XYZ } from "./model";

const h = UNIT / 2;
const corners = [
  [-1, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
];
const directions = [
  [-1, 0, 1],
  [0, 1, 0.91],
  [1, 0, 0.65],
  [0, -1, 0.77],
];

// Only emit faces bordering empty space. One buffer holds the enamel rim,
// the wall and ambient shading, including the underside of player bridges.
export function surface(map: Uint8Array) {
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const palette = materials.map((m) => ({ cap: new Color(m.cap), wall: new Color(m.wall) }));
  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, tint: Color, light: number, base = light) {
    const i = points.length / 3;
    points.push(...a, ...b, ...c, ...d);
    for (const s of [light, base, base, light]) colors.push(tint.r * s, tint.g * s, tint.b * s);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  for (let id = 0; id < map.length; id++) {
    if (!map[id]) continue;
    const [i, j, k] = cell(id);
    const [x, y, z] = center(i, j, k);
    const { cap, wall } = palette[map[id]];
    const top = !map[index(i, j + 1, k)];
    const edge = (corner: number, dy: number, r = h): XYZ => [
      x + corners[corner][0] * r,
      y + dy,
      z + corners[corner][1] * r,
    ];
    const shade = map[index(i + 1, j + 1, k)] || map[index(i, j + 1, k + 1)] ? 0.77 : 1;
    const brightness = shade * (0.87 + ((id * 373 + 91) % 131) * 0.0013);
    const lip = h - 0.044,
      inset = h - 0.035;
    if (top)
      quad(
        edge(0, h, inset),
        edge(1, h, inset),
        edge(2, h, inset),
        edge(3, h, inset),
        cap,
        brightness,
        0.94 * brightness,
      );
    if (!map[index(i, j - 1, k)]) quad(edge(3, -h), edge(2, -h), edge(1, -h), edge(0, -h), wall, 0.54);
    for (let n = 0; n < 4; n++) {
      const [dx, dz, light] = directions[n],
        m = (n + 1) % 4;
      if (top)
        quad(
          edge(n, h, inset),
          edge(n, lip),
          edge(m, lip),
          edge(m, h, inset),
          cap,
          brightness * 0.9,
          brightness * light * 0.72,
        );
      if (map[index(i + dx, j, k + dz)]) continue;
      const capY = top ? lip : h;
      quad(
        edge(n, capY),
        edge(n, h - 0.24),
        edge(m, h - 0.24),
        edge(m, capY),
        cap,
        light * 0.89,
        light * 0.8,
      );
      quad(edge(n, h - 0.24), edge(n, -h), edge(m, -h), edge(m, h - 0.24), wall, light, light * 0.81);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}
