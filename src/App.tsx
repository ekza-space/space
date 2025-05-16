import { useState, useMemo } from "react";
import Header from "./components/header";
import Ekza from "./components/ekza";
import { isFirefox, isMobile } from "react-device-detect";
import "@solana/wallet-adapter-react-ui/styles.css";
import {
  ConnectionProvider,
  WalletProvider
} from "@solana/wallet-adapter-react";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-wallets";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";

export default function App() {
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = useMemo(() => clusterApiUrl(network), [network]);
  const wallets = useMemo(() => [new PhantomWalletAdapter()], [network]);

  const [user, setUser] = useState({ loggedIn: false });
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  const [showConnect, setShowConnect] = useState(false);
  const [userName, setUserName] = useState("");

  function resetCharacter() {
    setCharName("");
    setCharPath("");
    localStorage.setItem("charName", "");
    localStorage.setItem("charPath", "");
  }

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <Header />
          <div className="relative">
          </div>
          <Ekza
            user={user}
            charName={charName}
            setCharName={setCharName}
            charPath={charPath}
            setCharPath={setCharPath}
          />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
