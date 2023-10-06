import Header from "./components/header";
import { useEffect, useState } from "react";
import Editor from "./components/editor";
import * as fcl from "@onflow/fcl";
import "../flow/config";
import { SayHi } from "./components/hi";
import Ekza from "./components/ekza";
import { isFirefox, isMobile } from "react-device-detect";

let appStatus = process.env.NODE_ENV;

export default function App() {
  const [user, setUser] = useState({ loggedIn: false });
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  const [sayHiLoaded, setSayHiLoaded] = useState(false);
  const loadSayHiOnce = () => {
    if (!sayHiLoaded && appStatus === "production") {
      setSayHiLoaded(true);
      return <SayHi />;
    }
    return null;
  };

  // config wallet
  useEffect(() => {
    fcl.currentUser().subscribe(setUser);

    if (isMobile) {
      alert("Not optimised for mobile phones. Use desktop computer.");
    }

    if (isFirefox) {
      alert(
        "Ufortunately Flow Core currently does not support Firefox :( Try log in with Chrome"
      );
    }
  }, []);

  function resetCharacter() {
    setCharName("");
    setCharPath("");
    localStorage.setItem("charName", "");
    localStorage.setItem("charPath", "");
  }

  return (
    <>
      {loadSayHiOnce()}
      <Header
        setShowEditor={setShowEditor}
        user={user}
        resetCharacter={resetCharacter}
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
        user={user}
        charName={charName}
        setCharName={setCharName}
        charPath={charPath}
        setCharPath={setCharPath}
      />
    </>
  );
}
