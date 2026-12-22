import type { GameId } from "./catalog";
import type { Game } from "./contract";

const key = (id: GameId) => "ekza.arcade.v1." + id;

export function readRecord(id: GameId): { best?: number; local: boolean } {
  try {
    const raw = localStorage.getItem(key(id));
    const n = Number(raw);
    return { best: raw?.trim() && Number.isFinite(n) && n >= 0 ? n : undefined, local: true };
  } catch {
    return { local: false };
  }
}

export function saveRecord(id: GameId, score: number) {
  try {
    localStorage.setItem(key(id), String(score));
    return true;
  } catch {
    return false;
  }
}

export function formatRecord(game: Game, value: number) {
  return game.unit === "s" ? value.toFixed(1) + " s" : value + " " + game.unit;
}
