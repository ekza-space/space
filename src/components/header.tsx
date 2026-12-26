import { LanguagePicker } from "../i18n/LanguagePicker";
import { tr } from "../i18n";
import { EkzaPanel } from "../features/ekza/EkzaPanel";
import SceneSelector from "./SceneSelector";
import { useEffect, useState } from "react";
import { useIsMobileUi } from "../utils/useIsMobileUi";
import type { SceneId } from "../world/types";
import SolanaConnectButton from "./SolanaConnectButton";
import { Link } from "react-router-dom";
import NetworkSwitcher from "./NetworkSwitcher";
import { closeStudioPreviewUrl, resolveStudioReturnUrl } from "../features/profile/studioAvatarPresentation";

type HeaderProps = {
  activeScene: SceneId;
  onSceneChange: (scene: SceneId) => void;
  studioPreview?: boolean;
  hall?: boolean;
  hallDetails?: React.ReactNode;
  online?: number;
};

function FullscreenButton({ close }: { close: () => void }) {
  const [active, setActive] = useState(!!document.fullscreenElement);
  const [error, setError] = useState(false);
  useEffect(() => {
    const sync = () => setActive(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  if (!document.fullscreenEnabled || window.self !== window.top) return null;
  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      close();
    } catch {
      setError(true);
    }
  };
  return (
    <div>
      <button type="button" onClick={toggle}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#84fff0] text-sm font-bold text-[#102838]">
        <svg width="18" height="18" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
          <path d={active ? "M2 6h4V2m8 0v4h4M2 14h4v4m8 0v-4h4" : "M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5"} />
        </svg>
        {active ? tr("Exit full screen") : tr("Full screen")}
      </button>
      {error && <p className="mt-2 text-xs" role="status">{tr("Your browser could not switch display modes.")}</p>}
    </div>
  );
}

export default function Header({ activeScene, onSceneChange, studioPreview = false, hall = false, hallDetails, online = 0 }: HeaderProps) {
  const STORAGE_KEY = "ekza.ui.headerCollapsed";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileUi = useIsMobileUi() || hall;

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [collapsed]);

  useEffect(() => { setMobileMenuOpen(false); }, [hall]);

  if (collapsed && !hall) {
    return (
      <div
        className="fixed left-[max(0.75rem,env(safe-area-inset-left))] top-[calc(env(safe-area-inset-top)+0.75rem)]"
        style={{ zIndex: 9000 }}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="rounded-lg border border-gray-800 bg-black/60 px-3 py-2 text-xs font-semibold text-white/90 backdrop-blur backdrop-filter transition-colors hover:bg-black/75 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label={tr("Show header")}
          title={tr("Show header")}
        >
          {tr("Show header")}
        </button>
      </div>
    );
  }

  // One responsive Studio header for both mobile and desktop: none of the
  // wallet, network, mint or default-avatar controls belong to this preview.
  if (studioPreview) {
    const returnUrl = resolveStudioReturnUrl(import.meta.env.VITE_STUDIO_URL);
    return (
      <header className="fixed left-0 right-0 top-0 z-[9000] border-b border-gray-800 bg-black/70 pt-[env(safe-area-inset-top)] text-white backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 sm:px-6 sm:py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-audiowide text-sm sm:text-lg">{tr("ekza space")}</span>
            <span className="rounded-full border border-cyan-300/30 px-2 py-1 text-xs text-cyan-100">{tr("Published avatar preview")}</span>
            <SceneSelector activeScene={activeScene} onChange={onSceneChange} />
          </div>
          <div className="flex items-center gap-3 text-sm">
            {returnUrl ? <a href={returnUrl} className="text-cyan-100 underline underline-offset-4">{tr("Return to Studio")}</a> :
              <button type="button" onClick={() => window.location.assign(closeStudioPreviewUrl(window.location.href))} className="underline underline-offset-4">{tr("Close preview")}</button>}
            <button type="button" onClick={() => setCollapsed(true)} className="rounded-lg border border-white/20 px-3 py-2 text-xs" aria-label={tr("Hide header")}>{tr("Hide")}</button>
          </div>
        </div>
      </header>
    );
  }

  if (mobileUi) {
    return (
      <>
        {hall ? (
          <button className="hall-menu" type="button" aria-label={tr("Open menu")} onClick={() => setMobileMenuOpen(true)}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 18 18"><path d="M1 4h16M1 9h16M1 14h16" stroke="currentColor" strokeWidth="1.7"/></svg>
            <span className="font-audiowide">{tr("ekza")}</span>
            <span className="hall-brand">{tr("Portal Hall")}</span>
            {online > 1 && <span className="hall-online" title={online + (" " + tr("online in Space 1"))}>
              {online > 99 ? "99+" : online}
            </span>}
          </button>
        ) : (
        <header
          className="fixed left-0 right-0 top-0 border-b border-gray-800 bg-black/40 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-white backdrop-blur backdrop-filter"
          style={{
            zIndex: 9000,
            paddingTop: "env(safe-area-inset-top)",
          }}
        >
          <div className="flex items-center justify-between gap-2 px-3 py-1 [&>button]:min-h-[44px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-gray-800 bg-black/50 px-3 py-2 text-xs font-semibold text-white/90"
              aria-label={tr("Open menu")}
              title={tr("Menu")}
            >
              {tr("Menu")}
            </button>
            <div className="text-sm font-audiowide tracking-wide text-white/95">
              {tr("ekza")}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80"
              aria-label={tr("Hide header")}
              title={tr("Hide")}
            >
              {tr("Hide")}
            </button>
          </div>
        </header>
        )}

        {mobileMenuOpen && (
          <div
            className="fixed inset-0"
            style={{ zIndex: 9100 }}
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              className="absolute inset-0 bg-black/60"
              onClick={() => setMobileMenuOpen(false)}
              aria-label={tr("Close menu overlay")}
            />
            <div
              className="absolute inset-x-0 top-0 max-h-full overflow-y-auto overscroll-contain border-b border-gray-800 bg-black/85 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-white backdrop-blur backdrop-filter"
              style={{
                maxWidth: hall ? "27rem" : undefined,
                paddingTop: "env(safe-area-inset-top)",
              }}
            >
              <div className="flex items-center justify-between px-3 py-3">
                <div className="text-base font-semibold">{tr("Menu")}</div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg border border-gray-800 bg-white/10 px-3 py-2 text-xs font-semibold text-white"
                >
                  {tr("Close")}
                </button>
              </div>

              <div className="flex flex-col gap-3 px-3 pb-4">
                <div className="flex items-center justify-between"><LanguagePicker /><FullscreenButton close={() => setMobileMenuOpen(false)} /></div>
                {hallDetails}
                <div className="flex items-center gap-3">
                  <span className="text-xs text-white/70">{tr("Scene")}</span>
                  <SceneSelector
                    activeScene={activeScene}
                    onChange={(scene) => {
                      onSceneChange(scene);
                      setMobileMenuOpen(false);
                    }}
                  />
                </div>

                <Link
                  to="/mint"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm text-cyan-200 underline underline-offset-4"
                >
                  {tr("Test mint · Devnet")}
                </Link>
                <EkzaPanel />

                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/70">{tr("Network")}</span>
                  <NetworkSwitcher />
                </div>
                <div className="pt-1">
                  <SolanaConnectButton className="rounded-lg border border-gray-800 bg-black/50 px-5 py-3 font-semibold text-white transition-colors duration-200 hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:cursor-not-allowed disabled:opacity-60" />
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <header
      className="fixed left-0 right-0 top-0 z-[2000] border-b border-gray-800 bg-black/40 text-white backdrop-blur backdrop-filter pt-[env(safe-area-inset-top)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-audiowide tracking-wide text-white drop-shadow sm:text-3xl">
            {tr("ekza space")}
          </h1>
          <SceneSelector activeScene={activeScene} onChange={onSceneChange} />
          <Link
            to="/mint"
            className="hidden rounded-full border border-cyan-300/40 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/20 sm:inline"
          >
            {tr("Test mint · Devnet")}
          </Link>
          <EkzaPanel />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguagePicker />
          <NetworkSwitcher className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-black/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30"
            aria-label={tr("Hide header")}
            title={tr("Hide header")}
          >
            {tr("Hide header")}
          </button>
          <SolanaConnectButton className="rounded-lg border border-gray-800 bg-black/50 px-6 py-3 font-semibold text-white transition-colors duration-200 hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:cursor-not-allowed disabled:opacity-60" />
        </div>
      </div>
    </header>
  );
}
