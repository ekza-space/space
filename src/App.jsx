import Header from "./components/header";
import { useEffect, useState } from "react";
import Editor from "./components/editor";
import * as fcl from "@onflow/fcl";
import "../flow/config";
import Ekza from "./components/ekza";
import { isFirefox, isMobile } from "react-device-detect";

import { SigningCosmWasmProvider } from "./wallets/keplr";
import chainInfo from "./wallets/keplr/cahiInfo";
import UniversalWallet from "./wallets";

export default function App() {
  const [user, setUser] = useState({ loggedIn: false });
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  const [showConnect, setShowConnect] = useState(false);
  const [walletConnected, setWalletConnected] = useState(false);
  const [userName, setUserName] = useState("");

  // config wallet
  useEffect(() => {
    fcl.currentUser().subscribe(setUser);

    if (isMobile) {
      alert("Not optimised for mobile phones. Use desktop computer.");
    }

    // if (isFirefox) {
    //   alert(
    //     "Ufortunately Flow Core currently does not support Firefox :( Try log in with Chrome"
    //   );
    // }
  }, []);

  function resetCharacter() {
    setCharName("");
    setCharPath("");
    localStorage.setItem("charName", "");
    localStorage.setItem("charPath", "");
  }

  return (
    <>
      <SigningCosmWasmProvider networkConfig={chainInfo}>
        {showConnect && (
          <UniversalWallet
            setShowConnect={setShowConnect}
            walletConnected={walletConnected}
            setWalletConnected={setWalletConnected}
            setUserName={setUserName}
            resetCharacter={resetCharacter}
          />
        )}
        <Header
          setShowEditor={setShowEditor}
          user={user}
          resetCharacter={resetCharacter}
          setShowConnect={setShowConnect}
          walletConnected={walletConnected}
          setWalletConnected={setWalletConnected}
          userName={userName}
          setUserName={setUserName}
        />
        <div className="relative">
          {showEditor && (
            <Editor
              setCharName={setCharName}
              setCharPath={setCharPath}
              setShowEditor={setShowEditor}
            />
          )}
        </div>
        <Ekza
          key={user}
          user={user}
          charName={charName}
          setCharName={setCharName}
          charPath={charPath}
          setCharPath={setCharPath}
        />
      </SigningCosmWasmProvider>
    </>
  );
}
