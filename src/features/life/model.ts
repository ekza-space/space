// Conway B3/S23 on a torus. Positive entries are cell ages. Negative
// entries fade over eight generations and never count as neighbours.
export const width = 64,
  depth = 48;
export type Point = readonly [number, number];
export const index = (x: number, z: number) =>
  (((z % depth) + depth) % depth) * width + (((x % width) + width) % width);

export const patterns = {
  glider: [".O.", "..O", "OOO"],
  ship: [".O..O", "O....", "O...O", "OOOO."],
  pulsar: [
    "..OOO...OOO..",
    ".............",
    "O....O.O....O",
    "O....O.O....O",
    "O....O.O....O",
    "..OOO...OOO..",
    ".............",
    "..OOO...OOO..",
    "O....O.O....O",
    "O....O.O....O",
    "O....O.O....O",
    ".............",
    "..OOO...OOO..",
  ],
  pentomino: [".OO", "OO.", ".O."],
  gun: [
    "........................O",
    "......................O.O",
    "............OO......OO............OO",
    "...........O...O....OO............OO",
    "OO........O.....O...OO",
    "OO........O...O.OO....O.O",
    "..........O.....O.......O",
    "...........O...O",
    "............OO",
  ],
  pen: ["O"],
  erase: ["O"],
};
export type Tool = keyof typeof patterns;

export function shape(tool: Tool, turns = 0): Point[] {
  const rows = patterns[tool],
    points: Point[] = [];
  const cx = Math.floor(Math.max(...rows.map((row) => row.length)) / 2);
  rows.forEach((row, z) =>
    [...row].forEach((ch, x) => {
      if (ch !== "O") return;
      let a = x - cx,
        b = z - Math.floor(rows.length / 2);
      for (let i = 0; i < turns; i++) [a, b] = [-b, a];
      points.push([a, b]);
    }),
  );
  return points;
}

export class Field {
  cells = new Int16Array(width * depth);
  private buffer = this.cells.slice();
  generation = 0;
  population = 0;

  stamp(points: Point[], x: number, z: number, erase = false) {
    for (const [dx, dz] of points) {
      const i = index(x + dx, z + dz);
      if (erase) {
        if (this.cells[i] > 0) this.population--;
        this.cells[i] = 0;
      } else if (this.cells[i] <= 0) {
        this.cells[i] = 1;
        this.population++;
      }
    }
  }

  step() {
    const cells = this.cells,
      next = this.buffer;
    let count = 0;
    for (let z = 0; z < depth; z++) {
      const row = z * width,
        up = index(0, z - 1),
        down = index(0, z + 1);
      for (let x = 0; x < width; x++) {
        const left = (x + width - 1) % width,
          right = (x + 1) % width,
          i = row + x;
        const n =
          +(cells[up + left] > 0) +
          +(cells[up + x] > 0) +
          +(cells[up + right] > 0) +
          +(cells[row + left] > 0) +
          +(cells[row + right] > 0) +
          +(cells[down + left] > 0) +
          +(cells[down + x] > 0) +
          +(cells[down + right] > 0);
        const age = cells[i];
        if (n === 3 || (age > 0 && n === 2)) {
          next[i] = age > 0 ? Math.min(255, age + 1) : 1;
          count++;
        } else next[i] = age > 0 ? -8 : Math.min(0, age + 1);
      }
    }
    this.population = count;
    this.generation++;
    this.buffer = cells;
    this.cells = next;
  }
}

// A repeatable opening with moving ships, two oscillators and evolving
// clusters. The clear command always starts at generation zero.
export function colony() {
  const field = new Field();
  const add = (tool: Tool, x: number, z: number, turns = 0) => field.stamp(shape(tool, turns), x, z);
  add("pulsar", 14, 14);
  add("pulsar", 49, 33);
  for (let k = 0; k < 4; k++) {
    add("glider", 24 + k * 5, 6, 0);
    add("glider", 40 - k * 5, 41, 2);
  }
  add("ship", 51, 6);
  add("ship", 12, 41, 2);
  add("pentomino", 30, 22);
  add("pentomino", 55, 17, 1);
  add("pentomino", 8, 30, 3);
  const acorn: Point[] = [
    [1, 0],
    [3, 1],
    [0, 2],
    [1, 2],
    [4, 2],
    [5, 2],
    [6, 2],
  ];
  field.stamp(acorn, 33, 13);
  field.stamp(acorn, 23, 31);
  return field;
}
