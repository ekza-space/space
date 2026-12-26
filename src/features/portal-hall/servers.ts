import { parseGame } from "../arcade/catalog";
import { resolveLinkUrl } from "../scenes/portal";
import { parsePlanet } from "../planets/model";
import { parseWorld } from "../orbit-isles/session";
import { decode } from "../orbit-isles/model";
import { courses } from "../sky-trail/courses";
import { readTrail } from "../sky-trail/model";
import { liveId } from "../sky-trail/cloud";
import { nightInvite } from "../multiplayer/invite";

export const invitationLimit = 6600;

function validFragment(hash: string, room: string) {
  if (room === "1" && parsePlanet(hash) !== undefined) return true;
  if (!hash || hash === "#build" || parseGame(hash,room)) return true;
  if (room === "1" && (hash === "#games" || hash === "#nightshift" || !!nightInvite(hash) || hash === "#radar" || hash === "#duel")) return true;
  if (room === "1" && (hash === "#forest" || courses.some(course => course.hash === hash))) return true;
  if (!/^#(?:world|trail)=[\w.-]+$/.test(hash)) return false;
  if (hash.startsWith("#trail=")) return !!(liveId(hash) || readTrail(hash));
  const world = parseWorld(hash);
  return !!world && (!world.link || !!liveId(world.link) || !!decode(world.link, world.slot));
}

// Never connect a wallet, room socket or Ekza account to an invitation's host.
// An internal snapshot can exceed the public portal URL limit. Only allow
// this for the fragment, after checking the host and the actual game data.
export function invitation(input: string, origin: string) {
  const text = input.trim();
  if (/^#?[1-9]\d{0,6}$/.test(text)) return { kind: "room" as const, room: text.replace("#", "") };
  if (text.length > invitationLimit || !/^https:\/\//i.test(text)) return null;
  const [base] = text.split("#", 1);
  const url = resolveLinkUrl(base);
  if (!url || url.protocol !== "https:") return null;
  if (url.origin === origin || url.origin === "https://space.ekza.io") {
    const match = /^\/(?:space|s)\/([1-9]\d{0,6})\/?$/.exec(url.pathname);
    const hash = text.slice(base.length);
    if (!match || !validFragment(hash, match[1])) return null;
    return { kind: "room" as const, room: match[1], hash };
  }
  const external = resolveLinkUrl(text);
  return external ? { kind: "external" as const, url: external } : null;
}

const key = "ekza.hall.servers.v1";

// Persist only manually pinned public addresses, never invitation links
// with parameters, shared drafts, usernames or credentials.
export function bookmark(text: string, origin: string) {
  const dest = invitation(text, origin);
  if (!dest) return null;
  if (dest.kind === "room") return dest.hash || dest.room === "1" ? null : dest.room;
  if (dest.url.search || dest.url.hash || dest.url.pathname !== "/") return null;
  return dest.url.origin;
}

export function readServers() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(value)) return [...new Set(value.filter((item): item is string =>
      typeof item === "string" && bookmark(item, location.origin) === item))].slice(0, 12);
  } catch { /* The browser can disable local storage. */ }
  return [];
}

export function writeServers(entries: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(entries));
    return true;
  } catch { return false; }
}
