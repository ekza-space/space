import SceneSelector from "./SceneSelector";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useEffect, useState } from "react";

type HeaderProps = {
  activeScene: string;
  onSceneChange: (scene: string) => void;
};

export default function Header({ activeScene, onSceneChange }: HeaderProps) {
  const STORAGE_KEY = "ekza.ui.headerCollapsed";
  const [collapsed, setCollapsed] = useState(false);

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
      <div className="fixed left-3 top-3 z-30">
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

  return (
    <header
      className="fixed top-0 z-20 w-full backdrop-blur backdrop-filter border-b border-gray-800 bg-black/40 text-white"
    >
      <div className="flex items-center justify-between px-6 py-3">
        <div className="flex items-center space-x-4">
          <h1 className="text-3xl font-audiowide tracking-wide text-white drop-shadow">
            ekza space
          </h1>
          <SceneSelector activeScene={activeScene} onChange={onSceneChange} />
          <a
            href="https://avatar.ekza.io"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-white/80 hover:text-white transition-colors"
          >
            setup avatar
          </a>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-black/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30"
            aria-label="Hide header"
            title="Hide header"
          >
            Hide header
          </button>
          <WalletMultiButton className="px-6 py-3 rounded-lg font-semibold transition-colors duration-200 focus:outline-none" />
        </div>
      </div>
    </header>
  );
}
