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
import { SayHi } from "./components/hi";
import { Character, UserWrapper } from "./components/character";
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
    if (!charName) return;
    if (isMobile) {
      alert("Not optimised for mobile phones. Use desktop computer.");
    }

    // connect
    console.log("Init socket connection:", serverURL);
    let socketConnection = io(serverURL);
    console.log("Socket connection created:");
    setSocketClient(socketConnection);

    // this returns save from memory leak
    return () => {
      if (socketClient) socketClient.disconnect();
    };
  }, [charName]);

  // socket client events
  useEffect(() => {
    if (!socketClient) return;
    console.log("socket client id: ", socketClient.id);
    socketClient.on("existing clients", (existingClients) => {
      console.log("load existing clients...: ", existingClients);
      console.log("settings clients: ", existingClients);
      setClients(existingClients);
    });

    let userCreds = { nickname: charName, avatar: charPath };
    console.log("emmit set user data: ", userCreds);
    socketClient.emit("set user data", userCreds);

    socketClient.on("new user", ({ id, userData }) => {
      if (socketClient.id !== id) {
        console.log("adding new user: ", id, userData);
        let update = { ...clients };
        update[id] = userData;
        console.log("settings clients: ", update);
        setClients(update);
      }
    });

    socketClient.on("delete", ({ id }) => {
      let updated = { ...clients };
      delete updated[id];
      console.log("settings clients: ", updated);
      setClients(updated);
    });

    socketClient.on("move", ({ id, position, rotation }) => {
      // console.log("clients: ", clients); // why it is always empty?!
      setClients((prevClients) => {
        if (id && prevClients[id]) {
          return {
            ...prevClients,
            [id]: {
              ...prevClients[id],
              position: position,
              rotation: rotation,
            },
          };
        }
        return prevClients;
      });
    });
  }, [socketClient]);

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
                const { position, avatar, nickname, rotation } =
                  clients[client];
                // if (!position) return;
                return (
                  <>
                    {avatar ? (
                      <Character
                        charPath={avatar}
                        rotationY={rotation}
                        position={position}
                        playerName={nickname}
                        isLocalPlayer={false}
                      />
                    ) : (
                      <UserWrapper
                        key={client}
                        id={client}
                        playerName={nickname}
                        position={[position[0], position[1] + 2, position[2]]}
                      />
                    )}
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
