import type { Cell, Direction, Input, Piece, Tile } from "./contract";

export const cell = (x: number, z: number): Cell => ({ x, z });
export const same = (a: Cell, b: Cell) => a.x === b.x && a.z === b.z;
export const inside = (p: Cell, width: number, depth: number) =>
  p.x >= 0 && p.x < width && p.z >= 0 && p.z < depth;
export const directions: Record<Direction, Cell> = {
  up: cell(0, -1),
  right: cell(1, 0),
  down: cell(0, 1),
  left: cell(-1, 0),
};
export const plus = (a: Cell, b: Cell) => cell(a.x + b.x, a.z + b.z);
export function vector(p: Cell, input: Input) {
  if (input === "action") return cell(0, 0);
  if (typeof input === "string") return directions[input];
  const dx = input.x - p.x,
    dz = input.z - p.z;
  return Math.abs(dx) > Math.abs(dz) ? cell(Math.sign(dx), 0) : cell(0, Math.sign(dz));
}
export function lane(input: Input, current: number, width: number) {
  const next = typeof input === "object" ? input.x : current + vector(cell(0, 0), input).x;
  return Math.min(width - 1, Math.max(0, next));
}
export function floor(width: number, depth: number, tile: (p: Cell) => Tile) {
  return Array.from({ length: width * depth }, (_, i) => tile(cell(i % width, Math.floor(i / width))));
}
export function pieces(points: Cell[], model: Piece["model"], color: string): Array<Piece & { at: Cell }> {
  return points.map((at, i) => ({ key: model + i, model, color, at }));
}
export const tenths = (n: number) => Math.round(10 * n) / 10;
