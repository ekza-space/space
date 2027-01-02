import { nightInvite } from "../multiplayer/invite";

export const gameId = /^[a-z0-9][a-z0-9-]{0,47}$/;
export type GameRoute = { id: string; invite?: string; trails?: true };

// Existing portals and shared 2v2 invitations keep their original addresses.
// The hash always selects a logical id. It cannot grant capabilities or supply a URL.
export function gameRoute(hash: string): GameRoute | null {
  if (hash === "#nightshift") return { id: "nightshift" };
  const invite = nightInvite(hash);
  if (invite) return { id: "nightshift", invite: invite.node + "." + invite.code };
  if (hash === "#game/birdverse/trails") return { id: "birdverse", trails: true };
  if (!hash.startsWith("#game/")) return null;
  const id = hash.slice(6);
  return gameId.test(id) ? { id } : null;
}
