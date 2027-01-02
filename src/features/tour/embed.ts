import { site, spaceLink, type Lang } from "./content";

export function productionHost(origin: string) {
  return origin === site || origin === "https://www.ekza.io";
}

// Message targets are derived only from the actual referring origin. A
// visitor-controlled parameter must never determine where questions go.
export function allowedHost(referrer: string, child: string, development: boolean) {
  let host: URL;
  try {
    host = new URL(referrer);
  } catch {
    return;
  }
  if (productionHost(host.origin)) return host.origin;
  const local = ["localhost", "127.0.0.1", "[::1]"];
  if (development && host.protocol === "http:" && local.includes(child) && local.includes(host.hostname))
    return host.origin;
}

// Leave room for short camera drags and horizontal pans.
export function returnSwipe(dx: number, dy: number) {
  return dy >= 80 && dy > 2 * Math.abs(dx);
}

// No arbitrary links, identifiers, or extra fields go through this bridge.
export function entryIntent(lang: Lang, href: string) {
  const hall = spaceLink(lang);
  if (href !== hall && href !== hall + "#omoba") return;
  return { type: "ekza:enter-space", world: href === hall ? "hall" : "omoba" };
}
