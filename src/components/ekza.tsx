// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useNavigate, useParams } from "react-router-dom";
import Header from "./header";
import { useSceneSelection } from "./SceneSelector";
import ChatPanel, { type ChatEntry } from "./ChatPanel";
import MobileControls from "./MobileControls";
import { VirtualControlsProvider } from "./input/VirtualControlsContext";
import { useIsMobileUi } from "../utils/useIsMobileUi";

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

// @ts-ignore
const envSocketUrl = (import.meta.env.VITE_SOCKET_URL || "").trim();
/** Realtime (Socket.IO). Prod: wss via https://wss.ekza.io (TLS on 443; origin server :300 behind proxy). */
const serverURL = envSocketUrl
  ? envSocketUrl
  : import.meta.env.PROD
    ? "https://wss.ekza.io"
    : "";

const CHAT_BUBBLE_MS = 5000;
const MAX_CHAT_LOG = 200;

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
  const [cubeLayoutMode, setCubeLayoutMode] = useState<"surface" | "plane">(
    "surface"
  );
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<ChatEntry[]>([]);
  const [chatTyping, setChatTyping] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const mobileUi = useIsMobileUi();
  const [chatBubbles, setChatBubbles] = useState<
    Record<string, { message: string; expiresAt: number }>
  >({});
  const chatTimeouts = useRef<Record<string, number>>({});
  const clientsRef = useRef<Record<string, any>>({});
  const lastLocalChatRef = useRef<{ message: string; sentAt: number } | null>(
    null
  );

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

  useEffect(() => {
    clientsRef.current = clients;
  }, [clients]);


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

        // Decode username stored as byte array
        setCharName(decodeByteArray(account.username));

        // Resolve avatar model path from NFT metadata
        try {
          const nftList = await fetchUserNFTs(connection, publicKey);
          const avatarNft = nftList.find(
            (n) => n.mint === account.avatarMint.toString()
          );
          if (avatarNft?.metadata) {
            console.log(
              "[avatar] metadata source",
              avatarNft.metadataSource || "unknown"
            );
            console.log("[avatar] metadata", avatarNft.metadata);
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
              console.log("[avatar] resolved model uri", charUrl);
              setCharPath(charUrl);
            } else {
              console.warn(
                "[avatar] no compatible 3d model found in metadata:",
                avatarNft.metadata
              );
            }
          } else {
            console.warn("[avatar] missing avatar metadata", {
              avatarMint: account.avatarMint?.toString?.(),
            });
          }
        } catch (metaErr) {
          console.warn("[avatar] unable to resolve avatar metadata", metaErr);
        }

        console.log("[avatar] profile loaded");
      } catch (err) {
        console.error("[avatar] failed to load user profile", err);
      }
    };

    loadProfile();
  }, [connected, anchorWallet, publicKey]);

  // TODO: add query user smart contract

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

  const handleSendChat = () => {
    if (!socketClient) return;
    const message = chatInput.trim();
    if (!message) return;
    lastLocalChatRef.current = { message, sentAt: Date.now() };
    const nickname =
      typeof charName === "string" && charName.trim().length > 0
        ? charName.trim()
        : "Unknown";
    socketClient.emit("chat message", { message, nickname });
    setChatInput("");
    setChatOpen(true);
  };

  useEffect(() => {
    if (!charPath) return;
    console.log("[avatar] charPath updated", charPath);
  }, [charPath]);

  // -------------------------------------------------
  // Establish exactly ONE socket.io connection
  // for the lifetime of this component.
  // -------------------------------------------------
  useEffect(() => {
    const socketConnection = serverURL ? io(serverURL) : io();
    setSocketClient(socketConnection);

    // Clean up on unmount
    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // socket client events
  useEffect(() => {
    if (!socketClient) return;

    socketClient.on("existing clients", (existingClients) => {
      setClients(existingClients);
    });

    if (charName || charPath) {
      const nickname =
        typeof charName === "string" && charName.trim().length > 0
          ? charName
          : "Unknown";
      const userCreds = { nickname, avatar: charPath };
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

  useEffect(() => {
    if (!socketClient) return;

    const matchesRecentLocal = (text: string) => {
      const local = lastLocalChatRef.current;
      if (!local) return false;
      const age = Date.now() - local.sentAt;
      return age >= 0 && age < 2000 && local.message === text;
    };

    const pickMessageText = (payload: Record<string, any>) => {
      const m =
        payload.message ?? payload.text ?? payload.body ?? payload.msg;
      return typeof m === "string" ? m : null;
    };

    const pickSenderId = (payload: Record<string, any>) => {
      const candidates = [
        payload.id,
        payload.socketId,
        payload.socket_id,
        payload.from,
        payload.userId,
        payload.user_id,
        payload.senderId,
        payload.clientId,
        payload.sid,
        payload.user?.id,
        payload.author?.id,
        payload.sender?.id,
      ];
      for (const v of candidates) {
        if (v == null || v === "") continue;
        const s = String(v).trim();
        if (s) return s;
      }
      return "";
    };

    const resolveIdByNickname = (nickname: string) => {
      const want = nickname.trim();
      if (!want) return "";
      const entries = Object.entries(clientsRef.current || {});
      const match = entries.find(
        ([, u]) =>
          typeof u?.nickname === "string" && u.nickname.trim() === want
      );
      return match ? match[0] : "";
    };

    const normalizeChatPayload = (payload: any) => {
      if (!payload) return null;
      if (typeof payload === "string") {
        if (matchesRecentLocal(payload) && socketClient?.id) {
          const fallbackNickname =
            typeof charName === "string" && charName.trim().length > 0
              ? charName
              : "Unknown";
          return {
            id: socketClient.id,
            nickname: fallbackNickname,
            message: payload,
          };
        }
        return { id: "", nickname: "Unknown", message: payload };
      }
      if (typeof payload !== "object") return null;

      const message = pickMessageText(payload);
      if (message === null) return null;

      let safeId = pickSenderId(payload);
      const nicknameRaw =
        payload.nickname ??
        payload.username ??
        payload.name ??
        payload.user?.name;
      const hasNickname =
        typeof nicknameRaw === "string" && nicknameRaw.trim().length > 0;
      let safeNickname = hasNickname ? nicknameRaw.trim() : "Unknown";

      if (!safeId && socketClient?.id && matchesRecentLocal(message)) {
        safeId = socketClient.id;
      }
      if (!safeId && hasNickname) {
        safeId = resolveIdByNickname(safeNickname);
      }
      if (safeId && safeId === socketClient.id) {
        if (!hasNickname && charName) {
          safeNickname = charName;
        }
      } else if (!hasNickname && safeId) {
        const knownNickname = clientsRef.current?.[safeId]?.nickname;
        if (typeof knownNickname === "string" && knownNickname.trim().length > 0) {
          safeNickname = knownNickname;
        }
      }
      return { id: safeId, nickname: safeNickname, message };
    };

    const handleChatMessage = (...args: any[]) => {
      let payload = args[0];
      if (
        args.length >= 2 &&
        typeof args[0] === "string" &&
        typeof args[1] === "string" &&
        args[0] !== args[1]
      ) {
        const a = args[0].trim();
        const b = args[1];
        if (/^[\w-]{8,}$/.test(a)) {
          payload = { id: a, message: b };
        }
      }
      const normalized = normalizeChatPayload(payload);
      if (!normalized) return;
      const { id, nickname, message } = normalized;
      const receivedAt = Date.now();
      setChatLog((prev) => {
        const next = [...prev, { id, nickname, message, receivedAt }];
        return next.slice(-MAX_CHAT_LOG);
      });

      if (id) {
        const expiresAt = Date.now() + CHAT_BUBBLE_MS;
        setChatBubbles((prev) => ({
          ...prev,
          [id]: { message, expiresAt },
        }));

        if (chatTimeouts.current[id]) {
          window.clearTimeout(chatTimeouts.current[id]);
        }
        chatTimeouts.current[id] = window.setTimeout(() => {
          setChatBubbles((prev) => {
            const entry = prev[id];
            if (!entry || entry.expiresAt !== expiresAt) {
              return prev;
            }
            const { [id]: _, ...rest } = prev;
            return rest;
          });
        }, CHAT_BUBBLE_MS);
      }
    };

    socketClient.on("chat message", handleChatMessage);
    return () => {
      socketClient.off("chat message", handleChatMessage);
      Object.values(chatTimeouts.current).forEach((timeoutId) => {
        window.clearTimeout(timeoutId);
      });
      chatTimeouts.current = {};
    };
  }, [socketClient, charName]);

  const controlsEnabled = !chatTyping && !(mobileUi && chatOpen);

  return (
    <VirtualControlsProvider>
      <>
        <Header activeScene={activeScene} onSceneChange={handleSceneChange} />

      {activeScene === "space" && (
        <SpaceScene
          sceneConfig={sceneConfig}
          charName={charName}
          charPath={charPath}
          socketClient={socketClient}
          clients={clients}
          chatBubbles={chatBubbles}
          localClientId={socketClient?.id}
          controlsEnabled={controlsEnabled}
        />
      )}

      {activeScene === "cosmos" && <CosmosScene sceneConfig={sceneConfig} />}

      {activeScene === "cube" && (
        <CubeSceneView
          sceneConfig={sceneConfig}
          selectedSlot={selectedSlot}
          cubeInputValue={cubeInputValue}
          visibleLayerCount={visibleLayerCount}
          layoutMode={cubeLayoutMode}
          onCubeInputChange={setCubeInputValue}
          onVisibleLayerChange={setVisibleLayerCount}
          onLayoutModeChange={setCubeLayoutMode}
          onSelectSlot={handleSlotSelect}
          onOpenWorld={handleOpenWorld}
          fallbackSpaceId={params.spaceId}
        />
      )}

        {mobileUi && !chatOpen && (
          <MobileControls
            controlsEnabled={controlsEnabled}
            chatOpen={chatOpen}
            onOpenChat={() => setChatOpen(true)}
            onFocusChatInput={() => {
              if (!chatOpen) {
                window.setTimeout(() => chatInputRef.current?.focus(), 0);
                return;
              }
              chatInputRef.current?.focus();
            }}
          />
        )}

        <ChatPanel
          open={chatOpen}
          onToggle={() => setChatOpen((prev) => !prev)}
          log={chatLog}
          input={chatInput}
          onInputChange={setChatInput}
          onSend={handleSendChat}
          hasConnection={Boolean(socketClient?.connected)}
          onInputFocusChange={setChatTyping}
          inputRef={chatInputRef}
          layout={mobileUi ? "mobile" : "default"}
        />
      </>
    </VirtualControlsProvider>
  );
}
