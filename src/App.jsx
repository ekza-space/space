import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Player } from "./components/player";
import { Ground } from "./components/Ground";
import Header from "./components/header";
import { useEffect, useState } from "react";
import Editor from "./components/editor";
import { isMobile } from "react-device-detect";

import * as fcl from "@onflow/fcl";
import "../flow/config";
import { getUserProfile } from "./utils/flow";
import { SayHi } from "./components/hi";
import { Character, UserWrapper } from "./components/character";

let serverProduction = "https://space.ekza.io/"; // TODO: move to .env
let serverLocalhost = ":3001"; // TODO: move to .env
let appStatus = process.env.NODE_ENV;
console.log("current app state: ", appStatus);

export default function App() {
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  // config wallet
  const [user, setUser] = useState({ loggedIn: false });
  useEffect(() => {
    fcl.currentUser().subscribe(setUser);
  }, []);

  // config socket.io
  const [socketClient, setSocketClient] = useState(null);
  const [clients, setClients] = useState({});
  useEffect(() => {
    if (isMobile)
      alert("Not optimised for mobile phones. Use desktop computer.");
    let serverURL =
      appStatus == "production" ? serverProduction : serverLocalhost;
    console.log("Init socket connection:", serverURL);
    let socketConnecton = io(serverURL);
    setSocketClient(socketConnecton);
    console.log("Socket connection created:", socketConnecton.id);
    return () => {
      if (socketClient) socketClient.disconnect();
    };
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
    if (!socketClient) return;
    socketClient.on("move", (clients) => {
      setClients(clients);
    });
  }, [socketClient]);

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
            {charName && (
              <Player
                charName={charName}
                charPath={charPath}
                socket={socketClient}
              />
            )}

            {Object.keys(clients)
              .filter((clientKey) => clientKey !== socketClient.id)
              .map((client) => {
                const { position } = clients[client];
                return (
                  <>
                    {/* <Character
                      charPath={
                        "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs"
                      }
                      position={position}
                    /> */}
                    <UserWrapper
                      key={client}
                      id={client}
                      position={[position[0], position[1] + 2, position[2]]}
                    />
                  </>
                );
              })}
            {/* <PointerLockControls /> */}
          </Physics>
        </Canvas>
      </KeyboardControls>
    </>
  );
}
