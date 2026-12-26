import { tr } from "../../i18n";
// A trail is a closed palette, not a room program. Links never contain asset
// URLs, HTML, player identifiers, scripts, or authority to edit the room.
export const WIDTH = 7;
export const DEPTH = 9;
export const TILE = 4;
export const STEP = 1.05;
export const START = WIDTH * DEPTH - 4;
export const FINISH = 3;
export const SURFACES = ["grass", "path", "ice"] as const;
export const ITEMS = ["none", "pine", "bloom", "crystal", "star"] as const;
export type Surface = typeof SURFACES[number];
export type Item = typeof ITEMS[number];
export type Tool = Surface | Exclude<Item, "none"> | "raise" | "erase";
type Tile = { surface: Surface; item: Item; height: number };
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrs"; // 3 × 5 × 3
const EMPTY = "_";
const prefix = "sky1-";

function encode(tile: Tile) {
  return alphabet[SURFACES.indexOf(tile.surface) + 3 * ITEMS.indexOf(tile.item) + 15 * tile.height];
}

export function tileAt(board: string, index: number): Tile | null {
  const n = alphabet.indexOf(board[index]);
  if (n < 0) return null;
  return { surface: SURFACES[n % 3], item: ITEMS[Math.floor(n / 3) % 5], height: Math.floor(n / 15) };
}

export function center(index: number, height = 0): [number, number, number] {
  return [(index % WIDTH - 3) * TILE, height * STEP, (Math.floor(index / WIDTH) - 4) * TILE];
}

export function cellAt(x: number, z: number) {
  const col = Math.round(x / TILE) + 3;
  const row = Math.round(z / TILE) + 4;
  return col < 0 || col >= WIDTH || row < 0 || row >= DEPTH ? -1 : row * WIDTH + col;
}

export function paint(board: string, index: number, tool: Tool): string {
  if (!Number.isInteger(index) || index < 0 || index >= board.length || index === START || index === FINISH) return board;
  const old = tileAt(board, index);
  const tile: Tile = old ?? { surface: "grass", item: "none", height: 0 };
  let symbol: string;
  if (tool === "erase") {
    symbol = tile.item === "none" ? EMPTY : encode({ ...tile, item: "none" });
  } else if (tool === "raise") {
    symbol = encode({ ...tile, height: (tile.height + 1) % 3 });
  } else if (tool === "grass" || tool === "path" || tool === "ice") {
    symbol = encode({ ...tile, surface: tool });
  } else {
    symbol = encode({ ...tile, item: tool });
  }
  return board.slice(0, index) + symbol + board.slice(index + 1);
}

// Fill intermediate tiles even on phones that coalesce pointer events.
export function line(from: number, to: number) {
  if (from < 0 || from === to) return [to];
  const x = from % WIDTH, z = Math.floor(from / WIDTH);
  const dx = to % WIDTH - x, dz = Math.floor(to / WIDTH) - z;
  const count = Math.max(Math.abs(dx), Math.abs(dz));
  return Array.from({ length: count }, (_, i) =>
    x + Math.round(dx * (i + 1) / count) + (z + Math.round(dz * (i + 1) / count)) * WIDTH);
}

export const BLANK = Array.from({ length: WIDTH * DEPTH }, (_, i) =>
  i === START || i === FINISH ? "A" : EMPTY).join("");

// A single missing path tile invites the first stroke. All three stars
// can then be collected by moving straight ahead, even with one thumb.
export const GAP = 5 * WIDTH + 3;
export const STARTER = [
  "__DAJ__",
  "__ABA__",
  "_D_M_G_",
  "_A_B_A_",
  "_GBMBJ_",
  "_______",
  "_J_M_D_",
  "__ABA__",
  "__GAD__",
].join("");

// All templates share the same portable format as player creations.
export const LAYOUTS = [
  { name: tr("Starter trail"), hint: tr("Fix the bridge"), board: STARTER },
  { name: tr("Crystal bend"), hint: tr("Follow the turns"), board: [
    "__JACOJ",
    "___J_C_",
    "_J___C_",
    "_OCCCOJ",
    "_C_J___",
    "_C___J_",
    "JOCC_J_",
    "___C___",
    "__JAD__",
  ].join("") },
  { name: tr("Bloom garden"), hint: tr("Explore both loops"), board: [
    "__GAG__",
    "_ABBBA_",
    "GM_G_MG",
    "_B___B_",
    "_ABMBA_",
    "_B___B_",
    "GM_D_MG",
    "_ABBBA_",
    "__DAG__",
  ].join("") },
  { name: tr("Blank grid"), hint: tr("Start from scratch"), board: BLANK },
];

export function trailCode(board: string) { return prefix + board; }

export function readTrail(input: string): string | null {
  if (input.length > 1024) return null;
  const code = input.trim().split("#trail=").pop()!;
  if (!code.startsWith(prefix)) return null;
  const board = code.slice(prefix.length);
  if (board.length !== WIDTH * DEPTH || board[START] !== "A" || board[FINISH] !== "A") return null;
  return [...board].every(c => c === EMPTY || alphabet.includes(c)) ? board : null;
}

export function starsOn(board: string) {
  return Array.from(board, (_, i) => i).filter(i => tileAt(board, i)?.item === "star");
}

export type TrailHistory = { board: string; before: string[]; after: string[] };
export const historyFor = (board: string): TrailHistory => ({ board, before: [], after: [] });
export function commit(history: TrailHistory, board: string): TrailHistory {
  if (history.board === board) return history;
  return { board, before: [...history.before.slice(-39), history.board], after: [] };
}
export function undo(history: TrailHistory): TrailHistory {
  const { before, after, board } = history;
  if (!before.length) return history;
  return { board: before[before.length - 1], before: before.slice(0, -1), after: [...after, board] };
}
export function redo(history: TrailHistory): TrailHistory {
  const { before, after, board } = history;
  if (!after.length) return history;
  return { board: after[after.length - 1], before: [...before, board], after: after.slice(0, -1) };
}

export const draftKey = (room: string) => "ekza.trail.v1." + room;
export function loadDraft(room: string) {
  try {
    const code = localStorage.getItem(draftKey(room));
    if (!code) return { board: STARTER, unavailable: false };
    const board = readTrail(code);
    return { board: board ?? STARTER, unavailable: !board };
  } catch {
    return { board: STARTER, unavailable: true };
  }
}
export function saveDraft(room: string, board: string) {
  try {
    localStorage.setItem(draftKey(room), trailCode(board));
    return true;
  } catch {
    return false;
  }
}
