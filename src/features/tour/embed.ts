import { site } from "./content";

// Message targets are derived only from the actual referring origin. A
// visitor-controlled parameter must never determine where questions go.
export function allowedHost(referrer: string, child: string, development: boolean) {
  let host: URL;
  try {
    host = new URL(referrer);
  } catch {
    return;
  }
  if (host.origin === site || host.origin === "https://www.ekza.io") return host.origin;
  const local = ["localhost", "127.0.0.1", "[::1]"];
  if (development && host.protocol === "http:" && local.includes(child) && local.includes(host.hostname))
    return host.origin;
}

// Leave room for short camera drags and horizontal pans.
export function returnSwipe(dx: number, dy: number) {
  return dy >= 80 && dy > 2 * Math.abs(dx);
}
