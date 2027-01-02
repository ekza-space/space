import { parseInvite } from "../multiplayer/invite";

// Both endpoints use this allowlist. Neither the inviter nor the room
// service can pass a URL, player identity or arbitrary room fragment.
export const games = ["duel", "life", "nightshift"] as const;
export type Game = typeof games[number];
export type Destination = { game: "life"; arena?: undefined } | { game: "nightshift" | "duel"; arena: string };
export type Invitation = { id: string; tag: string; game: Game; sent: boolean; ttl: number };

export function destination(game: unknown, arena?: unknown): Destination | undefined {
  if (game === "life" && arena === undefined) return { game };
  if (typeof arena !== "string") return;
  if (game === "duel" && /^[0-9a-f]{32}$/.test(arena)) return { game, arena };
  if (game === "nightshift" && arena.length <= 53) {
    const route = parseInvite(arena);
    if (route && arena === route.node + "." + route.code) return { game, arena };
  }
}

export function gameHash(target: Destination) {
  return target.game === "nightshift" ? "#nightshift=" + target.arena : "#" + target.game;
}

export function newDuel(): Destination {
  // The key stays in this tab. The friend learns it after accepting.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return { game: "duel", arena: Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("") };
}
