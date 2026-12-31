import { avatarKey, DEFAULT_AVATARS } from "./defaultAvatars";
import type { HubAvatar } from "./hubCatalogue";

export type Look = Pick<HubAvatar, "reference" | "name" | "author" | "collection" | "preview"> & {
  builtinId?: string;
  keywords?: string;
};

export const builtins: Look[] = DEFAULT_AVATARS.map(item => ({
  reference: item.url, name: item.name, author: item.author, collection: item.collection,
  preview: item.thumbnail || "", builtinId: item.id, keywords: item.keywords,
}));

export const favoritesKey = "ekza.avatar.favorites.v1";

export function readFavorites(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(avatarKey(favoritesKey)) || "[]");
    return Array.isArray(saved) ? [...new Set<string>(saved.filter(item => typeof item === "string"))] : [];
  } catch {
    return [];
  }
}

export function savedLooks(keys: string[], hub: HubAvatar[]) {
  const items = new Map<string, Look>([...builtins, ...hub].map(item => [item.reference, item]));
  return keys.map(key => items.get(key)).filter((item): item is Look => !!item);
}

export function nextLookIndex(count: number, index: number, step: 1 | -1 | "shuffle") {
  if (!count) return -1;
  if (step === "shuffle") {
    // Always change the preview when there's another possible choice.
    const next = Math.floor(Math.random() * (index < 0 ? count : count - 1));
    return index >= 0 && next >= index ? (next + 1) % count : next;
  }
  if (index < 0) return step === 1 ? 0 : count - 1;
  return (index + step + count) % count;
}
