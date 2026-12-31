import type { GameId } from "../arcade/catalog";
import type { ArcadeGate } from "./navigation";

// Gates offer shortcuts. The shelf also lists games without a gate.
export const gamesByGate = {
  Isles: "circuit",
  Forest: "lanterns",
  Stellar: "starfall",
  Relay: "courier",
  Reef: "tide",
} satisfies Record<ArcadeGate, GameId>;

export const arcadeGates = Object.keys(gamesByGate) as ArcadeGate[];

export function hasArcade(id: string): id is ArcadeGate {
  return Object.prototype.hasOwnProperty.call(gamesByGate, id);
}
