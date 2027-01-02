import { createMidi } from "./midi.mjs";
import { stars } from "../../kit.mjs";

// A generated, first-party bundle with no network or access to the Space account.
// JS and CSS are loaded only on first entry. The 3D world is already paused.
let loading;
function loadClassics() {
  if (loading) return loading;
  const js = document.createElement("script");
  const css = document.createElement("link");
  js.src = "./kids/forest.js";
  css.rel = "stylesheet";
  css.href = "./kids/forest.css";
  const add = el => new Promise((ok, fail) => {
    el.onload = () => ok();
    el.onerror = () => fail(new Error("Forest Piano resource unavailable"));
    document.head.append(el);
  });
  loading = Promise.all([add(css), add(js)]).then(() => {
    const api = window.ForestPiano;
    if (api?.protocol !== 1 || typeof api.mount !== "function") throw new Error("Unsupported Forest Piano version");
    return api;
  }).catch(error => {
    js.remove();
    css.remove();
    loading = undefined;
    throw error;
  });
  return loading;
}

export function mount(root, session) {
  const title = { ru: "Лесное пианино", en: "Forest Piano", zh: "森林钢琴" }[session.lang];
  const text = document.createElement("p");
  text.setAttribute("role", "status");
  text.textContent = title + "…";
  root.append(text);
  let live = true, close, midi;
  const surface = root.closest("#lesson");
  const reset = () => {
    delete root.dataset.forest;
    if (surface) delete surface.dataset.forest;
    close?.();
    midi?.dispose();
  };
  loadClassics().then(api => {
    if (!live) return;
    text.remove();
    root.dataset.forest = "true";
    if (surface) surface.dataset.forest = "true";
    midi = createMidi();
    close = api.mount(root, {
      exitLabel: surface?.querySelector("#leave")?.getAttribute("aria-label"),
      lang: session.lang, midi, exit: session.exit, progress: session.progress?.forest,
      save(forest) {
        if (!live) return;
        // Keep the 1.0 checkpoint (including any partially complete drills).
        const count = forest.earned.length;
        const earned = [1, 3, 6].filter(n => count >= n).length;
        session.save({ ...session.progress, forest, stars: Math.max(stars(session.progress), earned) });
      },
    });
  }).catch(() => {
    if (!live) return;
    reset();
    text.textContent = { ru: "Не удалось открыть пианино", en: "Piano could not start", zh: "无法打开钢琴" }[session.lang];
    root.replaceChildren(text);
  });
  return () => { live = false; reset(); };
}
