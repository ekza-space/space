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
import { UserWrapper } from "./components/character";
import { getAndSetUser, getRGBColor } from "./utils/basics";

let serverProduction = "https://space.ekza.io/"; // TODO: move to .env
let serverLocalhost = ":3001"; // TODO: move to .env
let appStatus = process.env.NODE_ENV;
let serverURL = appStatus == "production" ? serverProduction : serverLocalhost;
console.log("current app state: ", appStatus);

export default function App() {
  const [user, setUser] = useState({ loggedIn: false });
  const [showEditor, setShowEditor] = useState(false);
  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");
  const [socketClient, setSocketClient] = useState(null);
  const [clients, setClients] = useState({});

  // config wallet
  useEffect(() => {
    fcl.currentUser().subscribe(setUser);
  }, []);

  // get flow user
  useEffect(() => {
    if (!user) return;
    getAndSetUser(user, setCharName, setCharPath);
  }, [user]);

  // connect socket.io
  useEffect(() => {
    if (isMobile) {
      alert("Not optimised for mobile phones. Use desktop computer.");
    }

    console.log("Init socket connection:", serverURL);
    let socketConnecton = io(serverURL);
    console.log("Socket connection created:", socketConnecton.id);

    socketConnecton.on("move", (clients) => {
      setClients(clients);
    });

    setSocketClient(socketConnecton);

    // this returns save from memory leak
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
          style={{ backgroundColor: getRGBColor() }}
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
