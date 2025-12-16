import SceneSelector from "./SceneSelector";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

type HeaderProps = {
  activeScene: string;
  onSceneChange: (scene: string) => void;
};

export default function Header({ activeScene, onSceneChange }: HeaderProps) {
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

        <div className="flex">
          <WalletMultiButton className="px-6 py-3 rounded-lg font-semibold transition-colors duration-200 focus:outline-none" />
        </div>
      </div>
    </header>
  );
}
