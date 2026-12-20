import { createRoot } from "react-dom/client";
import App from "./App";

function syncAppViewport() {
  // A software keyboard can both shrink and pan the visual viewport
  // while fixed elements remain positioned against the layout viewport.
  const viewport = window.visualViewport;
  const style = document.documentElement.style;
  style.setProperty("--app-height", `${viewport?.height ?? window.innerHeight}px`);
  style.setProperty("--app-top", `${viewport?.offsetTop ?? 0}px`);
}

syncAppViewport();
window.addEventListener("resize", syncAppViewport);
window.addEventListener("orientationchange", syncAppViewport);
window.visualViewport?.addEventListener("resize", syncAppViewport);
window.visualViewport?.addEventListener("scroll", syncAppViewport);

const appRoot = document.getElementById("app");
if (!appRoot) {
  throw new Error("Missing #app root element");
}

const root = createRoot(appRoot);
root.render(<App />);
