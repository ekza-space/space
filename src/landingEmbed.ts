// Only the full Space client embedded by the EKZA landing page opts in.
// A standalone game (including a copied embed URL) keeps its normal shortcuts.
const landingOrigins = new Set(["https://ekza.io", "https://www.ekza.io"]);

export function isLandingEmbed(win: Window) {
  return win.parent !== win && new URLSearchParams(win.location.search).get("embed") === "landing";
}

export function connectLanding(win: Window) {
  if (!isLandingEmbed(win)) return;
  const doc = win.document;
  let host: string | undefined;
  let locked = false;

  const release = () => {
    if (!host) return;
    locked = false;
    if (doc.pointerLockElement) doc.exitPointerLock();
    win.parent.postMessage("ekza:space:release", host);
  };

  const keyDown = (event: KeyboardEvent) => {
    if (!host || event.key !== "Escape" || event.isComposing) return;
    // Preserve the current room and any open game menu when focus leaves.
    event.stopImmediatePropagation();
    if (!event.repeat) release();
  };

  const pointerLockChanged = () => {
    const wasLocked = locked;
    locked = Boolean(doc.pointerLockElement);
    // Browsers can consume Escape themselves while the pointer is locked.
    if (wasLocked && !locked) release();
  };

  const receive = (event: MessageEvent) => {
    if (event.source !== win.parent || !landingOrigins.has(event.origin)) return;
    if (event.data === "ekza:landing:connect") {
      host = event.origin;
      win.parent.postMessage("ekza:space:ready", host);
    }
  };

  win.addEventListener("message", receive);
  win.addEventListener("keydown", keyDown, { capture: true });
  doc.addEventListener("pointerlockchange", pointerLockChanged);
  return () => {
    win.removeEventListener("message", receive);
    win.removeEventListener("keydown", keyDown, { capture: true });
    doc.removeEventListener("pointerlockchange", pointerLockChanged);
  };
}
