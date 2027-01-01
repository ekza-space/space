import { tr } from "../i18n";
import { catalogUrl } from "./catalog";
import type { ExperienceFactory } from "./contract";
import { fetchRelease, inspectCommunity } from "./releases";

// Applied before author markup. Isolated releases bundle their R3F runtime, styles,
// and images into one HTML artifact. The sandbox assigns the document an opaque origin.
const frameCsp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'";

type LoadedExperience =
  | { mode: "scene"; factory: ExperienceFactory }
  | { mode: "frame"; html: string };

export function frameDocument(bytes: Uint8Array<ArrayBuffer>) {
  const policy = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${frameCsp}">`;
  // Only install this document via sandboxed srcDoc. A reusable host-origin
  // blob URL could also be opened as an unsandboxed top-level document.
  const html = policy + new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return { mode: "frame" as const, html };
}

export function inspectCommunityRelease(manifestUrl: string, signal: AbortSignal) {
  return inspectCommunity(manifestUrl, catalogUrl(), signal);
}

export async function loadExperience(releaseId: string, signal: AbortSignal, manifestUrl?: string): Promise<LoadedExperience> {
  const { mode, bytes } = await fetchRelease(releaseId, catalogUrl(), signal, fetch, manifestUrl);
  if (mode === "frame") {
    return frameDocument(bytes);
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
