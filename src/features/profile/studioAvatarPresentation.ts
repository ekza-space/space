import { tr } from "../../i18n";
/** UI policy only: the return destination comes from deployment config, never a launch query. */
export function resolveStudioReturnUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname;
    const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]" ||
      host.endsWith(".local") || /^10\.\d+\.\d+\.\d+$/.test(host) ||
      /^192\.168\.\d+\.\d+$/.test(host) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
    if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
        url.username || url.password || url.search || url.hash) return null;
    return url.toString();
  } catch { return null; }
}

export function closeStudioPreviewUrl(currentUrl: string): string {
  const url = new URL(currentUrl);
  url.searchParams.delete("studioAvatar");
  url.searchParams.delete("studioApi");
  return url.toString();
}

export type StudioRenderState = {
  objectUrl: string;
  renderStatus: "idle" | "rendering" | "ready" | "error";
  error: string | null;
};
export type StudioRenderEvent = { objectUrl: string; status: "ready" | "error" };

export const STUDIO_RENDER_ERROR = tr("This published model could not be rendered. No substitute avatar has been shown. Retry, or choose another model in Studio.");

/** Late events from a replaced/retried model cannot change the current preview. */
export function applyStudioRenderEvent<T extends StudioRenderState>(state: T, event: StudioRenderEvent): T {
  if (!event.objectUrl || event.objectUrl !== state.objectUrl || state.renderStatus === "error") return state;
  if (event.status === "ready") return { ...state, renderStatus: "ready" };
  return { ...state, renderStatus: "error", error: STUDIO_RENDER_ERROR };
}

/** Studio must show the exact approved bytes; legacy players retain their fallback. */
export function avatarFallbackUrl(strict: boolean, requestedUrl: string, fallbackUrl: string): string | null {
  return strict || !fallbackUrl || requestedUrl === fallbackUrl ? null : fallbackUrl;
}
