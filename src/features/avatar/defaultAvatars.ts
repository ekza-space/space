// Bundled, free default avatars — no NFT/mint required. These keep the world
// from feeling empty (an unset avatar otherwise renders as a plain orange
// sphere, see components/player.tsx `hasAvatar`). Assets live under
// public/avatars/defaults (see ATTRIBUTION.md — CC0, Polygonal-Mind
// "100 Avatars", https://github.com/ToxSam/open-source-avatars).
//
// Source format is VRM (a valid glTF 2.0 container), loaded through the
// existing plain GLTFLoader/useGLTF pipeline in components/character.tsx —
// no VRM library needed. VRM 0.x models face +Z instead of the -Z the app's
// camera expects, so `isDefaultAvatarUrl` below is used by Character to add a
// 180° yaw correction for these specific assets only.

export type DefaultAvatarEntry = {
  id: string;
  name: string;
  url: string;
  thumbnail?: string;
};

const DEFAULTS_BASE = "/avatars/defaults";

export const DEFAULT_AVATARS: DefaultAvatarEntry[] = [
  { id: "witch", name: "Witch", url: `${DEFAULTS_BASE}/witch.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/witch.webp` },
  { id: "astronaut", name: "Astronaut", url: `${DEFAULTS_BASE}/astronaut.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/astronaut.webp` },
  { id: "chad", name: "Chad", url: `${DEFAULTS_BASE}/chad.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/chad.webp` },
  { id: "jennifer", name: "Jennifer", url: `${DEFAULTS_BASE}/jennifer.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/jennifer.webp` },
  { id: "david", name: "David", url: `${DEFAULTS_BASE}/david.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/david.webp` },
  { id: "dracula", name: "Dracula", url: `${DEFAULTS_BASE}/dracula.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/dracula.webp` },
  { id: "zombie", name: "Zombie", url: `${DEFAULTS_BASE}/zombie.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/zombie.webp` },
  { id: "kate", name: "Kate", url: `${DEFAULTS_BASE}/kate.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/kate.webp` },
  { id: "old-moustache", name: "Old Moustache", url: `${DEFAULTS_BASE}/old-moustache.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/old-moustache.webp` },
  { id: "robert", name: "Robert", url: `${DEFAULTS_BASE}/robert.glb`, thumbnail: `${DEFAULTS_BASE}/thumbs/robert.webp` },
];

export const FALLBACK_DEFAULT_AVATAR = DEFAULT_AVATARS[0];

const SELECTED_DEFAULT_AVATAR_KEY = "ekza.avatar.default";

export function getSelectedDefaultAvatarId(): string {
  if (typeof window === "undefined") return FALLBACK_DEFAULT_AVATAR.id;

  try {
    const stored = window.localStorage.getItem(SELECTED_DEFAULT_AVATAR_KEY);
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
    window.localStorage.setItem(SELECTED_DEFAULT_AVATAR_KEY, id);
  } catch {
    // ignore
  }
}

export function getSelectedDefaultAvatar(): DefaultAvatarEntry {
  const id = getSelectedDefaultAvatarId();
  return DEFAULT_AVATARS.find((avatar) => avatar.id === id) ?? FALLBACK_DEFAULT_AVATAR;
}

/** The model url the world falls back to when there is no NFT/dev avatar. */
export function getDefaultAvatarUrl(): string {
  return getSelectedDefaultAvatar().url;
}

/**
 * VRM 0.x front-facing convention is +Z, opposite of the -Z this app's
 * characters otherwise face. Only our bundled default avatars need the
 * correction — NFT/dev-override models are ordinary glTF and already face
 * the way the rest of the app expects.
 */
export function isDefaultAvatarUrl(url: string): boolean {
  return typeof url === "string" && url.includes(`${DEFAULTS_BASE}/`);
}
