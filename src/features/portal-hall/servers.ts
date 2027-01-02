import { parseGame } from "../arcade/catalog";
import { resolveLinkUrl } from "../scenes/portal";
import { homeRoute } from "../my-space/model";
import { parsePlanet } from "../planets/model";
import { courses } from "../sky-trail/courses";
import { gameRoute } from "../game-portals/route";
import { kidsRoute } from "../kids/session";

export const invitationLimit = 6600;

function validFragment(hash: string, room: string) {
  if (room === "1" && (homeRoute(hash)?.kind === "visit" || parsePlanet(hash) !== undefined)) return true;
  if (!hash || parseGame(hash,room) || kidsRoute(hash, room)) return true;
  if (room === "1" && (hash === "#games" || hash === "#birds" || hash === "#life" || hash === "#life-solo" || gameRoute(hash) || hash === "#radar" || hash === "#duel" || hash === "#omoba")) return true;
  if (room === "1" && (hash === "#forest" || courses.some(course => course.hash === hash))) return true;
  return room === "1" && (hash === "#garden" || /^#garden=[a-f0-9]{32}$/.test(hash));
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
