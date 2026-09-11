import SceneSelector from "./SceneSelector";
import { useEffect, useState } from "react";
import { useIsMobileUi } from "../utils/useIsMobileUi";
import type { SceneId } from "../world/types";
import SolanaConnectButton from "./SolanaConnectButton";
import { Link } from "react-router-dom";
import NetworkSwitcher from "./NetworkSwitcher";
import AvatarPickerButton from "../features/avatar/AvatarPickerButton";
import { closeStudioPreviewUrl, resolveStudioReturnUrl } from "../features/profile/studioAvatarPresentation";

type HeaderProps = {
  activeScene: SceneId;
  onSceneChange: (scene: SceneId) => void;
  studioPreview?: boolean;
};

export default function Header({ activeScene, onSceneChange, studioPreview = false }: HeaderProps) {
  const STORAGE_KEY = "ekza.ui.headerCollapsed";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileUi = useIsMobileUi();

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

  if (collapsed) {
    return (
      <div
        className="fixed left-[max(0.75rem,env(safe-area-inset-left))] top-[calc(env(safe-area-inset-top)+0.75rem)]"
        style={{ zIndex: 9000 }}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="rounded-lg border border-gray-800 bg-black/60 px-3 py-2 text-xs font-semibold text-white/90 backdrop-blur backdrop-filter transition-colors hover:bg-black/75 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Show header"
          title="Show header"
        >
          Show header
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
            <span className="font-audiowide text-sm sm:text-lg">ekza space</span>
            <span className="rounded-full border border-cyan-300/30 px-2 py-1 text-xs text-cyan-100">Published avatar preview</span>
            <SceneSelector activeScene={activeScene} onChange={onSceneChange} />
          </div>
          <div className="flex items-center gap-3 text-sm">
            {returnUrl ? <a href={returnUrl} className="text-cyan-100 underline underline-offset-4">Return to Studio</a> :
              <button type="button" onClick={() => window.location.assign(closeStudioPreviewUrl(window.location.href))} className="underline underline-offset-4">Close preview</button>}
            <button type="button" onClick={() => setCollapsed(true)} className="rounded-lg border border-white/20 px-3 py-2 text-xs" aria-label="Hide header">Hide</button>
          </div>
        </div>
      </header>
    );
  }

  if (mobileUi) {
    return (
      <>
        <header
          className="fixed left-0 right-0 top-0 border-b border-gray-800 bg-black/40 text-white backdrop-blur backdrop-filter"
          style={{
            zIndex: 9000,
            paddingTop: "env(safe-area-inset-top)",
          }}
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-gray-800 bg-black/50 px-3 py-2 text-xs font-semibold text-white/90"
              aria-label="Open menu"
              title="Menu"
            >
              Menu
            </button>
            <div className="text-sm font-audiowide tracking-wide text-white/95">
              ekza
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80"
              aria-label="Hide header"
              title="Hide"
            >
              Hide
            </button>
          </div>
        </header>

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
              aria-label="Close menu overlay"
            />
            <div
              className="absolute left-0 right-0 top-0 border-b border-gray-800 bg-black/85 text-white backdrop-blur backdrop-filter"
              style={{
                paddingTop: "env(safe-area-inset-top)",
              }}
            >
              <div className="flex items-center justify-between px-3 py-3">
                <div className="text-base font-semibold">Menu</div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg border border-gray-800 bg-white/10 px-3 py-2 text-xs font-semibold text-white"
                >
                  Close
                </button>
              </div>

              <div className="flex flex-col gap-3 px-3 pb-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-white/70">Scene</span>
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
                  own a space
                </Link>
                <a
                  href="https://avatar.ekza.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-white/90 underline underline-offset-4"
                >
                  setup avatar
                </a>
                <AvatarPickerButton className="text-left text-sm text-white/90 underline underline-offset-4" />

                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/70">Network</span>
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
            ekza space
          </h1>
          <SceneSelector activeScene={activeScene} onChange={onSceneChange} />
          <Link
            to="/mint"
            className="hidden rounded-full border border-cyan-300/40 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/20 sm:inline"
          >
            Own a space
          </Link>
          <a
            href="https://avatar.ekza.io"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden text-sm text-white/80 transition-colors hover:text-white sm:inline"
          >
            setup avatar
          </a>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <AvatarPickerButton className="hidden rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-black/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30 sm:inline-flex" />
          <NetworkSwitcher className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-black/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30"
            aria-label="Hide header"
            title="Hide header"
          >
            Hide header
          </button>
          <SolanaConnectButton className="rounded-lg border border-gray-800 bg-black/50 px-6 py-3 font-semibold text-white transition-colors duration-200 hover:bg-black/70 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:cursor-not-allowed disabled:opacity-60" />
        </div>
      </div>
    </header>
  );
}
