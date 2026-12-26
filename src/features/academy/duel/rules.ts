import { tr } from "../../../i18n";
// Abstract puzzle coordinates. X advances one square per beat. On the first
// two levels the curve lies on the board. The third adds a cubic Z offset.
export type Player = { id: string; name: string };
export type Shot = { route: number; b: number };
export type Block = { t: number; z: number };
export type Arena = {
  id: number;
  seed: number;
  turn: number;
  pilots: Player[];
  score: number[];
  shot: Shot | null;
  block: Block | null;
  winner: number | null;
  ready: boolean[];
};
export type Levels = 1 | 2 | 3;
export const levels = [tr("Прямая"), tr("Парабола"), tr("Вираж в 3D")];
export const levelOf = (turn: number) => (Math.floor(turn / 2) + 1) as Levels;
export const fmt = (n: number) => String(n).replace("-", "−");
export function arena(level: number, seed: number): Arena {
  return {
    id: 0,
    turn: 2 * (level - 1),
    seed,
    score: [0, 0],
    pilots: [],
    winner: null,
    block: null,
    shot: null,
    ready: [false, false],
  };
}
// Mirrored by the authoritative Rust arena in realtime/duel.rs.
export function puzzle({ seed, turn }: Pick<Arena, "seed" | "turn">, route: number) {
  const n = seed + 7 * turn,
    level = levelOf(turn);
  const duration = level === 3 ? 6 : 6 + (n % 3);
  const k = level === 1 ? 0 : level === 2 ? 1 + route : 1 + (n % 2);
  const rise = level === 1 ? 1 + ((n + route) % 3) : k * ((n % 3) - 1);
  const b = k * duration + rise;
  const c = 18 + (n % 5);
  const end = c + duration * rise;
  const curve = level === 3 ? 1 - 2 * route : 0;
  const h = (t: number, dial = b) => c + t * (dial - k * t);
  const z = (t: number) => (curve * t * (6 - t) * (t - 3)) / 2;
  // Keep all legal roots off the central plane in 3D.
  const tick =
    level === 3 ? (rise < 0 ? 4 : Math.floor(n / 2) % 2 ? 5 : 2) : 2 + ((n + route) % (duration - 3));
  const gate = h(tick);
  const d = b * b - 4 * k * (gate - c);
  const roots =
    k === 0 ? [(gate - c) / b] : [...new Set([(b - Math.sqrt(d)) / (2 * k), (b + Math.sqrt(d)) / (2 * k)])];
  const future = roots.filter((t) => t >= 2 && t < duration);
  const valid = ({ t, z: depth }: Block) => Number.isInteger(t) && future.includes(t) && z(t) === depth;
  return { duration, level, k, b, c, curve, h, z, end, gate, d, roots, future, valid };
}
export type Puzzle = ReturnType<typeof puzzle>;
export function startDial(q: Puzzle) {
  const middle = q.k * q.duration;
  return middle === q.b ? middle - 1 : middle;
}
export function fire(g: Arena, input: Shot): Arena {
  if (g.shot) return g;
  const q = puzzle(g, input.route);
  if (input.b === q.b) return { ...g, shot: input };
  return finish({ ...g, shot: input }, 1 - (g.turn % 2));
}
export function intercept(g: Arena, input: Block): Arena {
  if (!g.shot || g.winner !== null) return g;
  const q = puzzle(g, g.shot.route);
  return finish({ ...g, block: input }, q.valid(input) ? 1 - (g.turn % 2) : g.turn % 2);
}
function finish(g: Arena, winner: number) {
  return { ...g, winner, score: g.score.map((n, i) => n + Number(i === winner)) };
}
export function nextRound(g: Arena): Arena {
  return { ...g, shot: null, block: null, winner: null, ready: [false, false], turn: g.turn + 1 };
}
export function attackStep(q: Puzzle) {
  return (
    "b = (" +
    q.end +
    " − " +
    q.c +
    (q.k ? " + " + q.k + "·" + q.duration + "²" : "") +
    ") / " +
    q.duration +
    " = " +
    q.b
  );
}
export function defendStep(q: Puzzle) {
  const rootText = q.k
    ? "D = " +
      q.b +
      "² − 4·" +
      q.k +
      "·" +
      (q.gate - q.c) +
      " = " +
      q.d +
      ".  t = (" +
      q.b +
      " ± √" +
      q.d +
      ") / " +
      2 * q.k
    : "t = (" + q.gate + " − " + q.c + ") / " + q.b;
  const reading = q.k ? "b = " + q.h(1) + " − " + q.c + " + " + q.k + " = " + q.b + ". " : "";
  return reading + rootText + " = " + q.roots.map(fmt).join((" " + tr("или") + " ")) + ".";
}
// Both launchers use one coordinate system. The counter reaches the gate
// on the selected beat even if its depth or the incoming height differs.
export type Vec = [number, number, number];
export const height = (h: number, q: Puzzle) => 4.18 + (h - q.c) * 0.146;
export function incoming(q: Puzzle, side: number, t: number, dial = q.b): Vec {
  return [(1 - 2 * side) * (t / q.duration - 0.5) * 18, height(q.h(t, dial), q), q.z(t)];
}
export function catcher(q: Puzzle, side: number, aim: Block, t: number): Vec {
  const [x, y, z] = incoming(q, side, q.duration);
  const u = Math.min(1, Math.max(0, (t - 1) / (aim.t - 1)));
  const target = incoming(q, side, aim.t);
  return [x + (target[0] - x) * u, y + (height(q.gate, q) - y) * u, z + (aim.z - z) * u];
}
