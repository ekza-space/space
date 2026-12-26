import type { GameId } from "../arcade/catalog";
import type { ArcadeGate } from "./navigation";

// Every game has one shelf entry. A gate can launch its game directly or offer it as a second action.
export const gamesByGate = {
  Isles: "circuit",
  Forest: "lanterns",
  Dunes: "vault",
  Stellar: "starfall",
  Relay: "courier",
  Amethyst: "bloom",
  Reef: "tide",
  Horizon: "dash",
  Lagoon: "frost",
} satisfies Record<ArcadeGate, GameId>;

export const arcadeGates = Object.keys(gamesByGate) as ArcadeGate[];

export function hasArcade(id: string): id is ArcadeGate {
  return Object.prototype.hasOwnProperty.call(gamesByGate, id);
}
