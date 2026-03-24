import { useEffect } from "react";

import type { VirtualControlsStore } from "../components/input/virtualControlsStore";

/**
 * KeyboardControls (@react-three/drei) tracks keys via keydown/keyup. When the tab
 * is hidden or the window loses focus, keyup often never fires, so movement sticks.
 * Synthetic keyup events clear drei's internal pressed state.
 *
 * Must stay in sync with KeyboardControls `map` in SpaceScene.
 */
const SYNTH_KEYUPS: KeyboardEventInit[] = [
  { key: "ArrowUp", code: "ArrowUp" },
  { key: "ArrowDown", code: "ArrowDown" },
  { key: "ArrowLeft", code: "ArrowLeft" },
  { key: "ArrowRight", code: "ArrowRight" },
  { key: "w", code: "KeyW" },
  { key: "W", code: "KeyW" },
  { key: "s", code: "KeyS" },
  { key: "S", code: "KeyS" },
  { key: "a", code: "KeyA" },
  { key: "A", code: "KeyA" },
  { key: "d", code: "KeyD" },
  { key: "D", code: "KeyD" },
  { key: " ", code: "Space" },
];

function releaseKeyboardMovementKeys() {
  for (const init of SYNTH_KEYUPS) {
    window.dispatchEvent(
      new KeyboardEvent("keyup", { ...init, bubbles: true })
    );
  }
}

export function useReleaseMovementInputOnHidden(
  virtualControls: VirtualControlsStore
) {
  useEffect(() => {
    const flush = () => {
      releaseKeyboardMovementKeys();
      virtualControls.reset();
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush();
      }
    };

    window.addEventListener("blur", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [virtualControls]);
}
