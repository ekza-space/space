import { fetchBytes, limits } from "../../experiences/releases";

// The guest package and an explicit loopback rehearsal use the same verified
// releases without contacting GitHub. No URL parameter can switch registries.
export const localMirror = import.meta.env.MODE === "guest" || (import.meta.env.VITE_LOCAL_GAMES === "1" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname));

export const gameFetch: typeof fetch = async (resource, options) => {
  if (!localMirror) return fetch(resource, options);
  const remote = new URL(String(resource));
  const html = remote.pathname.endsWith("/frame.html");
  const path = "/games/mirror" + remote.pathname;
  if (!html) return fetch(path, options);
  // Never serve executable game HTML on the host origin, even in a rehearsal.
  const bytes = await fetchBytes(path + ".b64", Math.ceil(limits.frame / 3) * 4,
    options?.signal ?? new AbortController().signal, fetch);
  const decoded = atob(new TextDecoder().decode(bytes));
  const frame = new Uint8Array(decoded.length);
  for (let i = 0; i < frame.length; i++) frame[i] = decoded.charCodeAt(i);
  return new Response(frame);
};
