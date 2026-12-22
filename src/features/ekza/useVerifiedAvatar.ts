import { useEffect, useState, useSyncExternalStore } from "react";
import { VERIFIED_AVATAR_PREFIX, type AvatarModel } from "@ekza/ts-sdk/web";
import { FALLBACK_DEFAULT_AVATAR, subscribeAvatarChange } from "../avatar/defaultAvatars";
import { isHubReference } from "../avatar/hubCatalogue";
import { acquireHubAvatar } from "../avatar/hubLibrary";
import { avatarLibrary, onCatalogueChanged } from "./avatarLibrary";

const ignore = () => () => {};

function useResolvedAvatar(path: string): string {
  const hub = isHubReference(path);
  const verified = path.startsWith(VERIFIED_AVATAR_PREFIX);
  const [retry, setRetry] = useState(0);
  const [resolved, setResolved] = useState<{ path: string; url: string }>();
  // Presence can arrive before the server's first approved catalogue. A
  // refresh with identical releases must not restart downloads or animation.
  const approved = useSyncExternalStore(
    verified ? onCatalogueChanged : ignore,
    () => verified && !!avatarLibrary.resolveReference(path),
    () => false,
  );
  useEffect(() => {
    if (!verified && !hub) return;
    setResolved(undefined);
    const avatar = approved && avatarLibrary.resolveReference(path);
    if (!avatar && !hub) return;
    const controller = new AbortController();
    let model: AvatarModel | undefined;
    let unsubscribe: (() => void) | undefined;
    const retryHub = () => setRetry(n => n + 1);
    const request = avatar
      ? avatarLibrary.acquire(avatar, controller.signal)
      : acquireHubAvatar(path, controller.signal);
    void request.then(
      value => {
        if (controller.signal.aborted) return value.release();
        model = value;
        setResolved({ path, url: value.objectUrl });
      },
      () => {
        if (!hub || controller.signal.aborted) return;
        // A saved choice can be temporarily offline. Re-selecting it has
        // the same reference, so listen for a fresh selection as well.
        setResolved({ path, url: FALLBACK_DEFAULT_AVATAR.url });
        unsubscribe = subscribeAvatarChange(retryHub);
        window.addEventListener("online", retryHub);
      },
    );
    return () => {
      unsubscribe?.();
      window.removeEventListener("online", retryHub);
      controller.abort();
      model?.release();
    };
  }, [path, verified, approved, hub, retry]);
  if (!verified && !hub) return path;
  return (hub || approved) && resolved?.path === path ? resolved.url : "";
}

// Guest rosters contain bundled paths only. Omit the Registry client from this build.
export const useVerifiedAvatar = import.meta.env.MODE === "guest"
  ? (path: string) => path
  : useResolvedAvatar;
