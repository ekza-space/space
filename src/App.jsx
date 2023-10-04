import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Player } from "./components/player";
import { Ground } from "./components/Ground";
import Header from "./components/header";
import { useEffect, useState } from "react";
import Editor from "./components/editor";

import * as fcl from "@onflow/fcl";
import "../flow/config";
import { getUserProfile, instantiate } from "./utils/flow";
import { ClearCharacter } from "./components/character";

export default function App() {
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  const [user, setUser] = useState({ loggedIn: false });
  useEffect(() => {
    fcl.currentUser().subscribe(setUser);
  }, []);

  function resetCharacter() {
    setCharName("");
    setCharPath("");
    localStorage.setItem("charName", "");
    localStorage.setItem("charPath", "");
  }

  const date = new Date();
  const hours = date.getHours();
  let value;

  useEffect(() => {
    console.log("char name was changed...");
  }, [charName]);

  if (hours >= 19 || hours <= 7) {
    // NIGHT - black
    console.log("set theme dark");
    value = 0;
    localStorage.setItem("day", false);
    document.body.classList.add("dark");
  } else if (hours >= 8) {
    // DAY - white
    console.log("set theme day");
    value = 255;
    localStorage.setItem("day", true);
    document.body.classList.remove("dark");
  }
  const colorValue = `rgb(${value}, ${value}, ${value})`;

  useEffect(() => {
    if (!user) return;

    // init(user);
    getUserProfile(user)
      .then((r) => {
        if (!r) return;
        console.log("response: ", r);
        let name = r.nickname;
        let path = r.avatarUrl;

        localStorage.setItem("charName", name);
        localStorage.setItem("charPath", path);
        setCharName(name);
        setCharPath(path);
        console.log("char name and path: ", name, path);

        // models example for development
        // let path = "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN"; // toka
        // let path = "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs"; // wotori
      })
      .catch((error) => {
        console.error("An error occurred: ", error);
        localStorage.setItem("charName", "");
        localStorage.setItem("charPath", "");
        setCharName(user?.addr);
        setCharPath("");
        // contract was not initiated by user...
      });
  }, [user]);

  return (
    <>
      <Header setShowEditor={setShowEditor} user={user} resetCharacter={resetCharacter} />
      <div className="relative">
        {showEditor && (
          <Editor
            setCharName={setCharName}
            setCharPath={setCharPath}
            setShowEditor={setShowEditor}
          />
        )}
      </div>
      <KeyboardControls
        map={[
          { name: "forward", keys: ["ArrowUp", "w", "W"] },
          { name: "backward", keys: ["ArrowDown", "s", "S"] },
          { name: "left", keys: ["ArrowLeft", "a", "A"] },
          { name: "right", keys: ["ArrowRight", "d", "D"] },
          { name: "jump", keys: ["Space"] },
        ]}
      >
        <Canvas
          camera={{ position: [5, 3, 14], near: 0.1, far: 1000, fov: 75 }}
          style={{ backgroundColor: colorValue }}
        >
          {/* <Stats showPanel={0} /> */}
          <ambientLight castShadow intensity={0.5} />
          <directionalLight
            castShadow
            intensity={3}
            color="white"
            position={[0, 1, 0]}
          />
          <OrbitControls />
          <Physics gravity={[0, -15, 0]}>
            <Ground />
            {charName && <Player charName={charName} charPath={charPath} />}
            {/* <PointerLockControls /> */}
          </Physics>
        </Canvas>
      </KeyboardControls>
    </>
  );
}
