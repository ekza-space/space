import { tr } from "../../i18n";
import type { useStudioAvatar } from "./useStudioAvatar";
import { closeStudioPreviewUrl, resolveStudioReturnUrl } from "./studioAvatarPresentation";

export function StudioAvatarStatus({ studio, inSpace = true }: { studio: ReturnType<typeof useStudioAvatar>; inSpace?: boolean }) {
  if (!studio.active) return null;
  const returnUrl = resolveStudioReturnUrl(import.meta.env.VITE_STUDIO_URL);
  const exit = () => window.location.assign(returnUrl || closeStudioPreviewUrl(window.location.href));
  return (
    <aside className="fixed bottom-24 left-4 z-[90] max-w-[min(340px,calc(100vw-32px))] rounded-xl border border-white/20 bg-slate-950/95 p-4 text-sm text-white shadow-xl">
      <div role={studio.error ? "alert" : "status"} aria-live="polite">
        <p className="font-semibold">{studio.loading ? tr("Preparing your published avatar…") : studio.error ? tr("Avatar unavailable") : studio.manifest?.name || tr("Creator Studio")}</p>
        {studio.error && <p className="mt-2 text-amber-200">{studio.error}</p>}
        {studio.loading && <p className="mt-1 text-white/65">{tr("Downloading and checking the approved model.")}</p>}
        {studio.manifest && <>
          {!studio.error && <p className="mt-1 text-white/65">{!inSpace ? tr("Choose Space above to view this avatar.") :
            studio.renderStatus === "ready" ? tr("Published model loaded · checksum verified") : tr("Checksum verified · preparing the 3D model…")}</p>}
          <p className="mt-1 break-all text-xs text-white/50">{tr("Version")} {studio.manifest.revisionId.slice(0, 8)} · {studio.manifest.license}</p>
          {studio.manifest.attribution && <p className="mt-1 text-xs text-white/65">{studio.manifest.attribution}</p>}
        </>}
      </div>
      <div className="mt-3 flex gap-3">
        {studio.error && <button type="button" onClick={studio.retry} className="rounded bg-cyan-300 px-3 py-1.5 font-semibold text-black">{tr("Retry")}</button>}
        <button type="button" onClick={exit} className="rounded border border-white/25 px-3 py-1.5">{returnUrl ? tr("Return to Studio") : tr("Close preview")}</button>
      </div>
    </aside>
  );
}
