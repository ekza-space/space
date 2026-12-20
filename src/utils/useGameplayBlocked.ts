import { useLayoutEffect, useState } from "react";

// The header, account and avatar dialogs own their own state. Some are
// portals under document.body and can be open on top of another dialog.
const BLOCKERS = [
  'dialog[open]:not([hidden])',
  '[aria-modal="true"]:not([aria-hidden="true"]):not([hidden])',
  '#purchased-avatar-panel',
  '.wallet-adapter-modal',
].join(",");

export function useGameplayBlocked(): boolean {
  const [blocked, setBlocked] = useState(false);

  useLayoutEffect(() => {
    const sync = () => setBlocked(document.querySelector(BLOCKERS) !== null);
    const observer = new MutationObserver(sync);
    // Ignore the transforms, styles and text that change during rendering.
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributeFilter: ["open", "hidden", "aria-modal", "aria-hidden"],
    });
    sync();
    return () => observer.disconnect();
  }, []);

  return blocked;
}
