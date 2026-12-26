import { tr } from "../i18n";
import { catalogUrl } from "./catalog";
import type { ExperienceFactory } from "./contract";
import { fetchRelease, inspectCommunity } from "./releases";

// Applied before author markup. Isolated releases bundle their R3F runtime, styles,
// and images into one HTML artifact. The sandbox assigns the document an opaque origin.
const frameCsp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'";

type LoadedExperience =
  | { mode: "scene"; factory: ExperienceFactory }
  | { mode: "frame"; url: string; dispose: () => void };

export function inspectCommunityRelease(manifestUrl: string, signal: AbortSignal) {
  return inspectCommunity(manifestUrl, catalogUrl(), signal);
}

export async function loadExperience(releaseId: string, signal: AbortSignal, manifestUrl?: string): Promise<LoadedExperience> {
  const { mode, bytes } = await fetchRelease(releaseId, catalogUrl(), signal, fetch, manifestUrl);
  if (mode === "frame") {
    const policy = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${frameCsp}">`;
    const url = URL.createObjectURL(new Blob([policy, bytes], { type: "text/html;charset=utf-8" }));
    return { mode: "frame", url, dispose: () => URL.revokeObjectURL(url) };
  }
  // Only host-approved, reviewed single-file modules may enter this branch. Once
  // evaluated, they have the same privileges as Space. No remote dependency imports.
  const url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
  try {
    const module = await import(/* @vite-ignore */ url);
    signal.throwIfAborted();
    if (typeof module.createExperience !== "function") throw new Error(tr("В игре отсутствует createExperience."));
    return { mode: "scene", factory: module.createExperience };
  } finally {
    URL.revokeObjectURL(url);
  }
}
