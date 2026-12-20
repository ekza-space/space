import { WebAvatarLibrary, type WebAvatar } from "@ekza/stellar-sdk/web";

// One active room server per Space tab. Equip and remote renderers share
// verified bytes, while login, persistence and presence belong to Space.
export const avatarLibrary = /* @__PURE__ */ new WebAvatarLibrary();
const listeners = new Set<() => void>();

export function replaceCatalogue(items: WebAvatar[]) {
  const catalogue = avatarLibrary.replaceCatalogue(items);
  for (const listener of listeners) listener();
  return catalogue;
}

export function onCatalogueChanged(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
