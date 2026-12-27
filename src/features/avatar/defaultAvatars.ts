// Orbit and Orbit Kitten have native idle, walk and run clips. Other bundled
// avatars are CC0 VRMs. The renderer detects VRM by content and handles both
// formats through one loader. See public/avatars/defaults/ATTRIBUTION.md.
//
// This module also holds the "bring your own VRM" selection: a persisted
// custom URL (https:// or ipfs://, survives reloads on this device) and a
// session-only override for a locally-picked .vrm file (a blob: URL, which
// cannot survive a reload or be shared to another device — see
// setSessionAvatarOverride).

export type DefaultAvatarEntry = {
  id: string;
  name: string;
  url: string;
  thumbnail?: string;
  keywords?: string;
  collection: string;
  author: string;
  license: "CC0" | null;
  sourceUrl: string;
  /** Stable multiplier after world-height normalization. */
  heightScale?: number;
};

const DEFAULTS_BASE = "/avatars/defaults";

export const DEFAULT_AVATAR_ATTRIBUTION = {
  collection: "100 Avatars R1",
  author: "Polygonal-Mind",
  license: "CC0" as const,
  sourceUrl: "https://github.com/ToxSam/open-source-avatars",
};

export const ORBIT_AVATAR: DefaultAvatarEntry = {
  id: "orbit",
  name: "Orbit",
  url: `${DEFAULTS_BASE}/orbit.glb`,
  thumbnail: `${DEFAULTS_BASE}/thumbs/orbit.webp`,
  collection: "Ekza Space",
  author: "Ekza",
  license: null,
  sourceUrl: "https://ekza.io/",
};

export const KITTEN_AVATAR: DefaultAvatarEntry = {
  ...ORBIT_AVATAR,
  id: "orbit-kitten",
  name: "Orbit Kitten",
  keywords: "cat kitty nightshift котик котёнок котенок кошка 小猫",
  url: `${DEFAULTS_BASE}/orbit-kitten.glb`,
  thumbnail: `${DEFAULTS_BASE}/thumbs/orbit-kitten.webp`,
};

export const FALLBACK_DEFAULT_AVATAR = ORBIT_AVATAR;

export const DEFAULT_AVATARS: DefaultAvatarEntry[] = [
  ORBIT_AVATAR,
  KITTEN_AVATAR,
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "witch", name: "Witch", url: `${DEFAULTS_BASE}/witch.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/witch.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "astronaut", name: "Astronaut", url: `${DEFAULTS_BASE}/astronaut.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/astronaut.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "chad", name: "Chad", url: `${DEFAULTS_BASE}/chad.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/chad.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "jennifer", name: "Jennifer", url: `${DEFAULTS_BASE}/jennifer.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/jennifer.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "david", name: "David", url: `${DEFAULTS_BASE}/david.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/david.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "dracula", name: "Dracula", url: `${DEFAULTS_BASE}/dracula.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/dracula.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "zombie", name: "Zombie", url: `${DEFAULTS_BASE}/zombie.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/zombie.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "kate", name: "Kate", url: `${DEFAULTS_BASE}/kate.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/kate.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "old-moustache", name: "Old Moustache", url: `${DEFAULTS_BASE}/old-moustache.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/old-moustache.webp` },
  { ...DEFAULT_AVATAR_ATTRIBUTION, id: "robert", name: "Robert", url: `${DEFAULTS_BASE}/robert.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/robert.webp` },
];

const SELECTED_DEFAULT_AVATAR_KEY = "ekza.avatar.default";
const AVATAR_SOURCE_KEY = "ekza.avatar.source";

// The account is set by the verified Space session. Never adopt an old
// browser-wide custom URL or a previous player's file on sign-in.
let owner: string | undefined;
export function avatarKey(key: string) {
  return owner ? key + ":" + owner : key;
}
export function setAvatarOwner(id?: string) {
  if (id === owner) return;
  replaceSessionAvatar(null);
  owner = id;
}

export type AvatarSourcePreference = "profile" | "local";

/** Profile means the avatarMint stored by the on-chain user profile wins. */
export function getAvatarSourcePreference(): AvatarSourcePreference {
  if (typeof window === "undefined") return "profile";
  try {
    return window.localStorage.getItem(avatarKey(AVATAR_SOURCE_KEY)) === "local"
      ? "local"
      : "profile";
  } catch {
    return "profile";
  }
}

export function setAvatarSourcePreference(source: AvatarSourcePreference) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(avatarKey(AVATAR_SOURCE_KEY), source);
  } catch {
    // ignore
  }
  notifyAvatarChanged();
}

export function getSelectedDefaultAvatarId(): string {
  if (typeof window === "undefined") return FALLBACK_DEFAULT_AVATAR.id;

  try {
    const stored = window.localStorage.getItem(avatarKey(SELECTED_DEFAULT_AVATAR_KEY));
    if (stored && DEFAULT_AVATARS.some((avatar) => avatar.id === stored)) {
      return stored;
    }
  } catch {
    // localStorage can fail in private browsing or under quota pressure.
  }

  return FALLBACK_DEFAULT_AVATAR.id;
}

export function setSelectedDefaultAvatarId(id: string) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(avatarKey(SELECTED_DEFAULT_AVATAR_KEY), id);
  } catch {
    // ignore
  }
  setAvatarSourcePreference("local");
}

export function getSelectedDefaultAvatar(): DefaultAvatarEntry {
  const id = getSelectedDefaultAvatarId();
  return DEFAULT_AVATARS.find((avatar) => avatar.id === id) ?? FALLBACK_DEFAULT_AVATAR;
}

/** True for one of the bundled gallery entries above (by url). */
export function isDefaultAvatarUrl(url: string): boolean {
  return typeof url === "string" && url.includes(`${DEFAULTS_BASE}/`);
}

/** Model-owned height override for a bundled avatar; neutral when unspecified. */
export function getDefaultAvatarHeightScale(url: string): number | undefined {
  if (typeof url !== "string") return undefined;
  return DEFAULT_AVATARS.find((avatar) => url.includes(avatar.url))?.heightScale;
}

// --- Bring-your-own VRM ----------------------------------------------------

const CUSTOM_AVATAR_URL_KEY = "ekza.avatar.customUrl";
const AVATAR_CHANGE_EVENT = "ekza:avatar-changed";

/**
 * A locally-picked .vrm file, held as a `blob:` object URL. This only makes
 * sense for the current tab/session — a blob URL is meaningless after a
 * reload or on another device — so it's kept in memory only, never
 * localStorage, and cleared whenever a new one (or none) is set.
 */
let sessionAvatarOverrideUrl: string | null = null;

function replaceSessionAvatar(next: string | null) {
  const previous = sessionAvatarOverrideUrl;
  sessionAvatarOverrideUrl = next;
  if (previous && previous !== next && previous.startsWith("blob:")) URL.revokeObjectURL(previous);
}

// Files only exist in the local browser. Other players should load a bundled
// avatar instead of receiving an unusable object URL or an inline payload.
export function shareableAvatarUrl(url: string) {
  return /^(blob|data):/i.test(url.trim()) ? FALLBACK_DEFAULT_AVATAR.url : url;
}

function notifyAvatarChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AVATAR_CHANGE_EVENT));
}

/**
 * Activates one bundled avatar as a single store transaction. Clearing the
 * session/custom overrides and selecting the gallery entry must be observed
 * as one change; exposing each intermediate state can start several model
 * loads for a single click.
 */
export function selectDefaultAvatar(id: string) {
  if (typeof window === "undefined") return;
  const selected =
    DEFAULT_AVATARS.find((avatar) => avatar.id === id) ??
    FALLBACK_DEFAULT_AVATAR;

  replaceSessionAvatar(null);
  try {
    window.localStorage.removeItem(avatarKey(CUSTOM_AVATAR_URL_KEY));
    window.localStorage.setItem(avatarKey(SELECTED_DEFAULT_AVATAR_KEY), selected.id);
    window.localStorage.setItem(avatarKey(AVATAR_SOURCE_KEY), "local");
  } catch {
    // localStorage can fail in private browsing or under quota pressure.
  }
  notifyAvatarChanged();
}

/**
 * Subscribes to every kind of avatar-selection change (bundled default pick,
 * persisted custom URL, session file override, or the same choice made in
 * another tab). Meant for React's useSyncExternalStore so consumers like
 * useUserProfile re-render live, without a page reload — required for the
 * session file override, which a reload would invalidate anyway.
 */
export function subscribeAvatarChange(callback: () => void, onStorageClear = callback): () => void {
  if (typeof window === "undefined") return () => {};
  // Other tabs also save rooms and accounts. Only a local avatar choice
  // should replace an equipped avatar or interrupt an in-flight selection.
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea && event.storageArea !== window.localStorage) return;
    if (event.key === null) onStorageClear();
    else if ([SELECTED_DEFAULT_AVATAR_KEY, AVATAR_SOURCE_KEY, CUSTOM_AVATAR_URL_KEY].map(avatarKey).includes(event.key)) {
      callback();
    }
  };
  window.addEventListener(AVATAR_CHANGE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(AVATAR_CHANGE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Accepts an `https://` or `ipfs://` link to a .vrm/.glb/.gltf file, same
 * validation as the room designer's "add a 3D model by link" field
 * (features/world-builder/roomAssetInput.ts `normalizeModelUrl`) — no
 * inline `data:` payloads, no bare/unrecognized protocols.
 */
export function normalizeAvatarUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  if (trimmed.startsWith("ipfs://")) return trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function getCustomAvatarUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(avatarKey(CUSTOM_AVATAR_URL_KEY));
    return stored && stored.trim() ? stored.trim() : null;
  } catch {
    return null;
  }
}

/** Persists (or, with `null`, clears) a custom avatar URL across reloads. */
export function setCustomAvatarUrl(url: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (url && url.trim()) {
      window.localStorage.setItem(avatarKey(CUSTOM_AVATAR_URL_KEY), url.trim());
    } else {
      window.localStorage.removeItem(avatarKey(CUSTOM_AVATAR_URL_KEY));
    }
  } catch {
    // localStorage can fail in private browsing or under quota pressure.
  }
  if (url && url.trim()) {
    replaceSessionAvatar(null);
    setAvatarSourcePreference("local");
  } else notifyAvatarChanged();
}

/**
 * Sets (or, with `null`, clears) the current-session-only local file
 * override. Takes priority over the persisted custom URL and the bundled
 * gallery — but only for this tab; it is intentionally never written to
 * localStorage (a blob: URL saved there would just 404 next session).
 */
export function setSessionAvatarOverride(url: string | null) {
  replaceSessionAvatar(url);
  if (url) setAvatarSourcePreference("local");
  else notifyAvatarChanged();
}

export function getSessionAvatarOverride(): string | null {
  return sessionAvatarOverrideUrl;
}

export function getGuestAvatarUrl(): string {
  return getSelectedDefaultAvatar().url;
}

/**
 * The model url the world falls back to when there is no NFT/dev avatar:
 * this session's locally-picked file, else the persisted custom URL, else
 * the selected bundled default.
 */
export function getDefaultAvatarUrl(): string {
  if (sessionAvatarOverrideUrl) return sessionAvatarOverrideUrl;
  const custom = getCustomAvatarUrl();
  if (custom) return custom;
  return getSelectedDefaultAvatar().url;
}
