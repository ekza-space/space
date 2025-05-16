import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Player } from "./player";
import { Ground } from "./Ground";
import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";

import { Character, UserWrapper } from "./character";
import { getAndSetUserFlow, getRGBColor } from "../utils/basics";

import sdk from "../../sdk/src";
import { useWallet, useAnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import type { UserProfile } from "../../sdk/src";
import { decodeByteArray } from "../utils/bytes";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { fetchUserNFTs } from "../utils/fetchUserNfts";

let serverProduction = "https://space.ekza.io/"; // TODO: move to .env
let serverLocalhost = ":3001"; // TODO: move to .env
// let appStatus = process.env.NODE_ENV; // TODO: 
let appStatus = "production";
let serverURL = appStatus == "production" ? serverProduction : serverLocalhost;
console.log("current app state: ", appStatus);

export default function Ekza() {
  const [socketClient, setSocketClient] = useState<Socket | null>(null);
  const [clients, setClients] = useState({});

  const [charName, setCharName] = useState("");
  const [charPath, setCharPath] = useState("");

  const { publicKey, connected } = useWallet();
  const anchorWallet = useAnchorWallet();


  // ---------------------------------------------
  // Fetch the on‑chain user profile once the wallet
  // is connected and populate charName/charPath.
  // ---------------------------------------------
  useEffect(() => {
    const loadProfile = async () => {
      if (!connected || !anchorWallet || !publicKey) return;

      try {
        const connection = new Connection(clusterApiUrl("devnet"));
        const provider = new AnchorProvider(
          connection,
          anchorWallet,
          AnchorProvider.defaultOptions()
        );
        const program = new Program<UserProfile>(
          sdk.idlJson as UserProfile,
          provider
        );
        const avatars = sdk.create(provider, program);

        // Derive PDA and fetch profile account
        const [profilePda] = avatars.getProfilePda();
        const account = await program.account.userProfile.fetch(profilePda);
        console.log("account fetched", account)

        // Decode username stored as byte array
        setCharName(decodeByteArray(account.username));

        // Resolve avatar model path from NFT metadata
        try {
          const nftList = await fetchUserNFTs(connection, publicKey);
          console.log("user nfts: ", nftList)
          const avatarNft = nftList.find(
            (n) => n.mint === account.avatarMint.toString()
          );
          console.log("nftList: ", nftList)
          console.log("avatarNft: ", avatarNft)
          if (avatarNft?.metadata) {
            // Attempt to resolve the GLB model hash from the NFT metadata structure
            let modelHash: string | undefined;

            // 1. Prefer an explicit animation_url (commonly used for 3D assets)
            if (avatarNft.metadata.animation_url) {
              modelHash = avatarNft.metadata.animation_url;
            }

            // 2. Fallback: search the properties.files array for a GLB/GLTF binary entry
            if (
              !modelHash &&
              Array.isArray(avatarNft.metadata.properties?.files)
            ) {
              const modelFile = avatarNft.metadata.properties.files.find(
                (f: any) =>
                  f.type === "model/gltf-binary" ||
                  (f.uri &&
                    (f.uri.endsWith(".glb") || f.uri.endsWith(".gltf")))
              );
              modelHash = modelFile?.uri;
            }

            if (modelHash) {
              // Character component expects a direct model URL
              const charUrl = modelHash;
              console.log("modelPath: ", charUrl)
              setCharPath(charUrl);
            } else {
              console.warn(
                "No GLB model hash found in avatar NFT metadata:",
                avatarNft.metadata
              );
            }
          }
        } catch (metaErr) {
          console.warn("Unable to resolve avatar NFT metadata", metaErr);
        }

        console.log("Profile successfully loaded");
      } catch (err) {
        console.error("Failed to load user profile:", err);
      }
    };

    loadProfile();
  }, [connected, anchorWallet, publicKey]);

  // get consoms user
  useEffect(() => {
    console.log("load user...");
    console.log("getting user...");
    // TODO: add query user smart contract
  }, []);

  useEffect(() => {
    console.log("char path was updated: ", charPath);
  }, [charPath]);

  // connect socket.io
  useEffect(() => {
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

  useEffect(() => {
    console.log("clients loaded: ", clients);
  }, [clients]);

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
        if (update) {
          // setClients(update);
        }
      }
    });

    socketClient.on("delete", ({ id }) => {
      let updated = { ...clients };
      delete updated[id];
      console.log("settings clients: ", updated);
      // setClients(updated);
    });

    socketClient.on("move", ({ id, position, rotation, avatar, nickname }) => {
      // console.log("clients: ", clients); // why it is always empty?!
      console.log("someone moves...", id, position, rotation);
      setClients((prevClients) => {
        if (id && prevClients) {
          return {
            ...prevClients,
            [id]: {
              ...prevClients[id],
              position: position,
              rotation: rotation,
              avatar: avatar,
              nickname: nickname,
            },
          };
        }
        return prevClients;
      });
    });
  }, [socketClient]);

  return (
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

          <Player
            charName={charName}
            charPath={charPath}
            socket={socketClient}
          />

          {clients &&
            Object.keys(clients)
              .filter((clientKey) => clientKey !== socketClient?.id)
              .map((client) => {
                const { position, avatar, nickname, rotation } =
                  clients[client];
                if (!Math.abs(rotation)) return; // this used to filter out ghost clients
                // if (!client) return;
                console.log("client rnder", client);
                return (
                  <>
                    {avatar && nickname ? (
                      <Character
                        key={client}
                        charPath={avatar}
                        rotationY={rotation}
                        position={position}
                        playerName={nickname}
                        isLocalPlayer={false}
                      />
                    ) : (
                      <UserWrapper
                        key={client}
                      // position={[position[0], position[1] + 2, position[2]]}
                      />
                    )}
                  </>
                );
              })}

          {/* <PointerLockControls /> */}
        </Physics>
      </Canvas>
    </KeyboardControls>
  );
}
