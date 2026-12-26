import { tr } from "../../i18n";
import type { Game } from "./contract";

// No eager imports of any rules or scene. A URL can only select an
// explicit member of this list, never a module path.
export const catalog = {
  circuit: {
    name: tr("Light Loop"),
    description: tr("Light every tile in a single trail. Step back to undo."),
    accent: "#7affdc",
    background: "#164966",
    unit: "moves",
    icon: "M6 6h8a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h9M6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM20 20h1",
    load: () => import("./games/circuit"),
  },
  lanterns: {
    name: tr("Glow Echo"),
    description: tr("Watch the fireflies, then repeat their order. Three rounds."),
    accent: "#dcff83",
    background: "#124c43",
    unit: "s",
    icon: "M12 8v10M12 10C3-4-2 10 9 13c-11 4-2 12 3 2 5 10 14 2 3-2C26 10 21-4 12 10ZM10 3l2 4 2-4",
    load: () => import("./games/lanterns"),
  },
  vault: {
    name: tr("Sun Vault"),
    description: tr("Push both relics onto the golden seals. You can undo a push."),
    accent: "#ffd078",
    background: "#874635",
    unit: "moves",
    icon: "M12 2 2 7v10l10 5 10-5V7Zm0 20V12l10-5M2 7l10 5M7 4.5l10 5",
    load: () => import("./games/vault"),
  },
  starfall: {
    name: tr("Starfall"),
    description: tr("Catch seven falling stars before three slip past you."),
    accent: "#ffe582",
    background: "#493579",
    unit: "misses",
    icon: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
    load: () => import("./games/starfall"),
  },
  courier: {
    name: tr("Rush Post"),
    description: tr("Pick up each box and reach its flag. Three deliveries in 45 seconds."),
    accent: "#8fe5ff",
    background: "#163973",
    unit: "s",
    icon: "M7 5h14v14H7ZM7 6l7 6 7-6M2 9h2m-3 4h3m-2 4h2",
    load: () => import("./games/courier"),
  },
  bloom: {
    name: tr("Petal Pop"),
    description: tr("Bloom every flower. Tapping one flips it and its four neighbours."),
    accent: "#ffb2e2",
    background: "#713263",
    unit: "moves",
    icon: "M12 6C8-3 2 5 6 9c-8 0-5 10 2 7-3 8 11 8 8 0 7 3 10-7 2-7 4-4-2-12-6-3ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    load: () => import("./games/bloom"),
  },
  tide: {
    name: tr("Tide Hop"),
    description: tr("Cross the crab lanes and reach the flag. Rest on the sandbars."),
    accent: "#7effed",
    background: "#006580",
    unit: "s",
    icon: "M2 9q3-3 6 0t6 0 6 0M2 14q3-3 6 0t6 0 6 0M2 19q3-3 6 0t6 0 6 0",
    load: () => import("./games/tide"),
  },
  dash: {
    name: tr("Solar Dash"),
    description: tr("Change lanes around cones and jump over the striped rails. Survive twelve gates."),
    accent: "#ffae66",
    background: "#913660",
    unit: "hits",
    icon: "M3 15h18M6 15a6 6 0 0 1 12 0M12 2v3M3 5l2 2m16-2-2 2M6 19h12",
    load: () => import("./games/dash"),
  },
  frost: {
    name: tr("Ice Drift"),
    description: tr("Slide until you hit a rock or an edge. Collect all four crystals."),
    accent: "#a5eaff",
    background: "#374b92",
    unit: "moves",
    icon: "M2 8l5-5h10l5 5-10 13ZM2 8h20M9 8l3 13 3-13-3-5Z",
    load: () => import("./games/frost"),
  },
} satisfies Record<string, Game>;
export type GameId = keyof typeof catalog;
export const ids = Object.keys(catalog) as GameId[];
export function gameLink(id: GameId) {
  return "#game=" + id;
}
export function parseGame(hash: string, room?: string) {
  return room === "1" ? ids.find((id) => gameLink(id) === hash) : undefined;
}
