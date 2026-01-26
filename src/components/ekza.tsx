// @ts-nocheck
import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useNavigate, useParams } from "react-router-dom";
import Header from "./header";
import { useSceneSelection } from "./SceneSelector";

import CosmosScene from "./scenes/CosmosScene";
import CubeSceneView from "./scenes/CubeSceneView";
import SpaceScene from "./scenes/SpaceScene";

import sdk from "../../sdk/src";
import { useWallet, useAnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, clusterApiUrl } from "@solana/web3.js";
import type { UserProfile } from "../../sdk/src";
import { decodeByteArray } from "../utils/bytes";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { fetchUserNFTs } from "../utils/fetchUserNfts";

let appStatus = "production";

// @ts-ignore
const envSocketUrl = (import.meta.env.VITE_SOCKET_URL || "").trim();
const serverURL = envSocketUrl
  ? envSocketUrl
  : import.meta.env.PROD
    ? "https://space.ekza.io/"
    : "";

console.log("current app state: ", appStatus);

type RouteContext =
  | { type: "space"; id?: string }
  | { type: "cosmos"; id?: string }
  | { type: "cube"; id?: string }
  | { type: "default" };

type EkzaProps = {
  routeContext?: RouteContext;
};

export default function Ekza({ routeContext }: EkzaProps) {
  const [socketClient, setSocketClient] = useState<Socket | null>(null);
  const [clients, setClients] = useState({});
  const [activeScene, setActiveScene] = useSceneSelection("space");
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [cubeInputValue, setCubeInputValue] = useState("");
  const [visibleLayerCount, setVisibleLayerCount] = useState(1);

  const SCENE_CONFIG: Record<string, { background: string }> = {
    space: {
      background: "#000000",
    },
    cosmos: {
      background: "#000000",
    },
    cube: {
      background: "#000000",
    },
  };

  const sceneConfig = SCENE_CONFIG[activeScene] || SCENE_CONFIG.space;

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
    if (selectedSlot) {
      console.log("selected slot:", selectedSlot);
    }
  }, [selectedSlot]);

  const navigate = useNavigate();
  const params = useParams();

  // Sync scene with current route
  useEffect(() => {
    if (routeContext?.type === "space") {
      setActiveScene("space");
    } else if (routeContext?.type === "cosmos") {
      setActiveScene("cosmos");
    } else if (routeContext?.type === "cube") {
      setActiveScene("cube");
    }
  }, [routeContext, setActiveScene]);

  const handleSceneChange = (scene: string, targetId?: string | number) => {
    setActiveScene(scene);
    if (scene === "space") {
      const id = targetId ?? selectedSlot?.globalId ?? params.spaceId ?? 1;
      navigate(`/space/${id}`, { replace: true });
    } else if (scene === "cosmos") {
      navigate("/cosmos", { replace: true });
    } else if (scene === "cube") {
      navigate("/cube", { replace: true });
    }
  };

  const handleSlotSelect = (slot: any) => {
    setSelectedSlot(slot);
    if (slot?.globalId) {
      setCubeInputValue(String(slot.globalId));
    }
  };

  const handleOpenWorld = (targetId?: string | number) => {
    const fallbackId = targetId ?? selectedSlot?.globalId ?? params.spaceId ?? 1;
    handleSceneChange("space", fallbackId);
  };

  useEffect(() => {
    console.log("char path was updated: ", charPath);
  }, [charPath]);

  // -------------------------------------------------
  // Establish exactly ONE socket.io connection
  // for the lifetime of this component.
  // -------------------------------------------------
  useEffect(() => {
    console.log("Init socket connection:", serverURL || "same-origin");
    const socketConnection = serverURL ? io(serverURL) : io();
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
    <>
      <Header activeScene={activeScene} onSceneChange={handleSceneChange} />

      {activeScene === "space" && (
        <SpaceScene
          sceneConfig={sceneConfig}
          charName={charName}
          charPath={charPath}
          socketClient={socketClient}
          clients={clients}
        />
      )}

      {activeScene === "cosmos" && <CosmosScene sceneConfig={sceneConfig} />}

      {activeScene === "cube" && (
        <CubeSceneView
          sceneConfig={sceneConfig}
          selectedSlot={selectedSlot}
          cubeInputValue={cubeInputValue}
          visibleLayerCount={visibleLayerCount}
          onCubeInputChange={setCubeInputValue}
          onVisibleLayerChange={setVisibleLayerCount}
          onSelectSlot={handleSlotSelect}
          onOpenWorld={handleOpenWorld}
          fallbackSpaceId={params.spaceId}
        />
      )}
    </>
  );
}
