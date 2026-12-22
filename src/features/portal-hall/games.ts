import type { GameId } from "../arcade/catalog";
import type { Gate } from "./navigation";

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
} satisfies Record<Gate, GameId>;
