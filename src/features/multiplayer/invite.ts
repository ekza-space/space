// Invitations contain a logical route key. Only the trusted directory may
// choose the actual socket origin, and the seat token never leaves its tab.
export type Invite = { node: string; code: string };
export function parseInvite(raw: string): Invite | null {
  const match = /^([a-z][a-z0-9-]{0,39})\.([2-9A-HJ-NP-Z]{12})$/i.exec(raw.trim());
  return match ? { node: match[1].toLowerCase(), code: match[2].toUpperCase() } : null;
}
export function nightInvite(hash: string) {
  return hash.startsWith("#nightshift=") ? parseInvite(hash.slice(12)) : null;
}
export function arenaOrigin(origin: string) {
  if (origin === "local") return origin;
  try {
    const url = new URL(origin);
    if (
      url.origin === origin &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))
    )
      return origin;
  } catch {
    /* malformed operator response */
  }
  return null;
}
