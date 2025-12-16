// @ts-nocheck
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { KeyboardControls, OrbitControls } from "@react-three/drei";
import { Player } from "./player";
import { Ground } from "./ground";
import { useEffect, useState, Suspense } from "react";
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

let appStatus = "production";

// @ts-ignore
const serverURL = import.meta.env.PROD
  ? "https://space.ekza.io/"
  : "http://localhost:3001";

console.log("current app state: ", appStatus);

type RouteContext =
  | { type: "space"; id?: string }
  | { type: "default" };

type EkzaProps = {
  routeContext?: RouteContext;
};

export default function Ekza({ routeContext }: EkzaProps) {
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
          console.log("nftList: ", nftList);
          const avatarNft = nftList.find(
            (n) => n.mint === account.avatarMint.toString()
          );
          console.log("avatarNft: ", avatarNft);
          if (avatarNft?.metadata) {
            let modelFile: any = null;

            const files = avatarNft.metadata?.properties?.files;
            if (Array.isArray(files)) {
              modelFile = files.find((f: any) =>
                f.type === "model/gltf-binary" || f.type === "model/vrm"
              );
            }

            if (!modelFile && avatarNft.metadata.animation_url) {
              modelFile = { uri: avatarNft.metadata.animation_url };
            }

            if (modelFile?.uri) {
              const charUrl = modelFile.uri;
              console.log("modelPath: ", charUrl);
              setCharPath(charUrl);
            } else {
              console.warn(
                "No compatible 3D model found in avatar NFT metadata:",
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
    if (routeContext?.type === "space") {
      console.log("route type: space");
      if (routeContext.id) {
        console.log("space id:", routeContext.id);
      }
    } else {
      console.log("route type: default");
    }
  }, [routeContext]);

  useEffect(() => {
    console.log("char path was updated: ", charPath);
  }, [charPath]);

  // -------------------------------------------------
  // Establish exactly ONE socket.io connection
  // for the lifetime of this component.
  // -------------------------------------------------
  useEffect(() => {
    console.log("Init socket connection:", serverURL);
    const socketConnection = io(serverURL);
    console.log("Socket connection created:", socketConnection.id);
    setSocketClient(socketConnection);

    // Clean up on unmount
    return () => {
      socketConnection.disconnect();
    };
  }, []);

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

    if (charName || charPath) {
      const userCreds = { nickname: charName, avatar: charPath };
      console.log("emit set user data: ", userCreds);
      socketClient.emit("set user data", userCreds);
    }

    socketClient.on("new user", ({ id, userData }) => {
      if (socketClient.id === id) return;            // ignore ourselves
      setClients(prev => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          ...userData,
        },
      }));
    });

    socketClient.on("delete", (id) => {
      setClients(prev => {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      });
    });

    socketClient.on("move", ({ id, position, rotation, avatar, nickname }) => {
      setClients((prev) => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          // make sure we hand React a *new* array reference each tick
          position: Array.isArray(position) ? [...position] : position,
          rotation,
          avatar,
          nickname,
        },
      }));
    });
  }, [socketClient, charName, charPath]);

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
        <Suspense fallback={null}>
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
                    if (!position) return null;     // only skip completely missing data
                    // if (!client) return;
                    console.log("client rnder", client);
                    return avatar && nickname ? (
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
                        position={[position[0], position[1] + 2, position[2]]}
                        name={nickname || "Undefined"}
                    />
                    );
                })}

            {/* <PointerLockControls /> */}
            </Physics>
        </Suspense>
      </Canvas>
    </KeyboardControls>
  );
}
