import { useEffect, useState, useSyncExternalStore } from "react";
import { VERIFIED_AVATAR_PREFIX, type AvatarModel } from "@ekza/stellar-sdk/web";
import { avatarLibrary, onCatalogueChanged } from "./avatarLibrary";

const ignore = () => () => {};

function useRegistryAvatar(path: string): string {
  const verified = path.startsWith(VERIFIED_AVATAR_PREFIX);
  const [resolved, setResolved] = useState<{ path: string; url: string }>();
  // Presence can arrive before the server's first approved catalogue. A
  // refresh with identical releases must not restart downloads or animation.
  const approved = useSyncExternalStore(
    verified ? onCatalogueChanged : ignore,
    () => verified && !!avatarLibrary.resolveReference(path),
    () => false,
  );
  useEffect(() => {
    if (!verified) return;
    setResolved(undefined);
    const avatar = approved && avatarLibrary.resolveReference(path);
    if (!avatar) return;
    const controller = new AbortController();
    let model: AvatarModel | undefined;
    void avatarLibrary.acquire(avatar, controller.signal).then(
      value => {
        if (controller.signal.aborted) return value.release();
        model = value;
        setResolved({ path, url: value.objectUrl });
      },
      () => { /* Keep the remote player's fallback until the reference changes. */ },
    );
    return () => {
      controller.abort();
      model?.release();
    };
  }, [path, verified, approved]);
  return verified ? (approved && resolved?.path === path ? resolved.url : "") : path;
}

// Guest rosters contain bundled paths only. Omit the Registry client from this build.
export const useVerifiedAvatar = import.meta.env.MODE === "guest"
  ? (path: string) => path
  : useRegistryAvatar;
