import type { RemoteClients } from "../../world/types";

export const BROWSER_PRESENCE_STORAGE_KEY = "ekza.realtime.presence.v1";

const PRESENCE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

type PresenceStorage = Pick<Storage, "getItem" | "setItem">;

export const isValidPresenceToken = (value: unknown): value is string =>
  typeof value === "string" && PRESENCE_TOKEN_PATTERN.test(value);

// A full-site player belongs to one mounted client. Holding the token in
// memory also handles duplicated tabs, which can inherit sessionStorage.
export const createPresenceToken = (): string => {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  // Modern browsers always take one of the cryptographic branches above.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random()
    .toString(36)
    .slice(2)}`;
};

export const resolvePresenceToken = (
  storage: PresenceStorage | undefined,
  generate: () => string = createPresenceToken
): string => {
  try {
    const stored = storage?.getItem(BROWSER_PRESENCE_STORAGE_KEY);
    if (isValidPresenceToken(stored)) return stored;
  } catch {
    // Privacy modes can expose localStorage but throw when it is accessed.
  }

  const generated = generate();
  const token = isValidPresenceToken(generated) ? generated : createPresenceToken();
  try {
    storage?.setItem(BROWSER_PRESENCE_STORAGE_KEY, token);
  } catch {
    // A per-page token still keeps reconnects correct when storage is blocked.
  }
  return token;
};

export const getOrCreateBrowserPresenceToken = (): string => {
  let storage: PresenceStorage | undefined;
  try {
    storage = typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    storage = undefined;
  }
  return resolvePresenceToken(storage);
};

/** Remove the current socket from a server snapshot without mutating it. */
export const withoutOwnSocket = (
  clients: RemoteClients,
  socketId: string | undefined
): RemoteClients => {
  if (!socketId || !(socketId in clients)) return clients;
  const filtered = { ...clients };
  delete filtered[socketId];
  return filtered;
};
