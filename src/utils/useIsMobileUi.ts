import { useEffect, useState } from "react";

export function useIsMobileUi() {
  const [enabled, setEnabled] = useState(() => detect());

  useEffect(() => {
    setEnabled(detect());

    const hoverQuery = window.matchMedia?.("(hover: none)");

    const update = () => setEnabled(detect());

    if (hoverQuery) {
      if (typeof hoverQuery.addEventListener === "function") {
        hoverQuery.addEventListener("change", update);
      }
    }
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);

    return () => {
      if (hoverQuery && typeof hoverQuery.removeEventListener === "function") {
        hoverQuery.removeEventListener("change", update);
      }
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return enabled;
}

function detect(): boolean {
  if (typeof window === "undefined") return false;

  // (hover: none) is the most reliable signal — it's true on phones/tablets
  // and false on desktops (even desktops with touch screens have hover).
  const noHover = window.matchMedia?.("(hover: none)")?.matches;
  if (noHover) return true;

  // Fallback: touch + narrow viewport (catches edge cases).
  const hasTouch =
    "ontouchstart" in window ||
    (typeof navigator !== "undefined" &&
      typeof (navigator as any).maxTouchPoints === "number" &&
      (navigator as any).maxTouchPoints > 0);
  const narrow = window.innerWidth <= 900;

  return hasTouch && narrow;
}
