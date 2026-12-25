import type { GameId } from "../arcade/catalog";
import type { ArcadeGate } from "./navigation";

// Secondary actions. Walking into a portal keeps its original destination.
export const gamesByGate = {
  Origin: "circuit",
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
