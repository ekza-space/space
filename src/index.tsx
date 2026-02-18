import { createRoot } from "react-dom/client";
import App from "./App";

document.body.innerHTML = '<div style="height: 100%" id="app"></div>';

function syncAppHeightVar() {
  // iOS Safari viewport height is not stable with browser UI.
  // Use innerHeight/visualViewport to keep the app exactly full-screen.
  const height = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

syncAppHeightVar();
window.addEventListener("resize", syncAppHeightVar);
window.addEventListener("orientationchange", syncAppHeightVar);
window.visualViewport?.addEventListener("resize", syncAppHeightVar);


const root = createRoot(document.getElementById("app"));
root.render(<App />);
