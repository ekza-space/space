import Header from "./components/header";
import { useEffect, useState } from "react";
import Editor from "./components/editor";
import * as fcl from "@onflow/fcl";
import "../flow/config";
import { SayHi } from "./components/hi";
import Ekza from "./components/ekza";

let appStatus = process.env.NODE_ENV;

export default function App() {
  const [user, setUser] = useState({ loggedIn: false });
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  // config wallet
  useEffect(() => {
    fcl.currentUser().subscribe(setUser);
  }, []);

  function resetCharacter() {
    setCharName("");
    setCharPath("");
    localStorage.setItem("charName", "");
    localStorage.setItem("charPath", "");
  }

  return (
    <>
      {appStatus === "production" && <SayHi />}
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
