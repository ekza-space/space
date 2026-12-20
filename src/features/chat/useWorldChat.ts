import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ChatEntry } from "../../components/ChatPanel";
import { REALTIME_EVENTS } from "../../realtime/protocol";
import type { ChatMessagePayload, RealtimeSocket } from "../../realtime/protocol";
import type { ChatBubbleState, RemoteClients } from "../../world/types";

const CHAT_BUBBLE_MS = 5000;
const MAX_CHAT_LOG = 200;

type UseWorldChatOptions = {
  socketClient: RealtimeSocket | null;
  charName: string;
  clients: RemoteClients;
  enabled?: boolean;
  roomId?: string;
};

export function useWorldChat({
  socketClient,
  charName,
  clients,
  enabled = true,
  roomId,
}: UseWorldChatOptions) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<ChatEntry[]>([]);
  const [chatTyping, setChatTyping] = useState(false);
  const [chatBubbles, setChatBubbles] = useState<Record<string, ChatBubbleState>>(
    {}
  );
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatTimeouts = useRef<Record<string, number>>({});
  const messageCounter = useRef(0);
  const clientsRef = useRef<RemoteClients>({});

  useEffect(() => {
    clientsRef.current = clients;
  }, [clients]);

  const handleSendChat = () => {
    if (!socketClient?.connected || !enabled) return;
    const message = chatInput.trim();
    if (!message) return;

    const nickname = charName.trim() || "Unknown";
    socketClient.emit(REALTIME_EVENTS.chatMessage, { message, nickname });
    setChatInput("");
    setChatOpen(true);
  };

  useEffect(() => {
    setChatInput("");
    setChatLog([]);
    setChatBubbles({});
    return () => {
      Object.values(chatTimeouts.current).forEach((timer) => window.clearTimeout(timer));
      chatTimeouts.current = {};
    };
  }, [roomId]);

  useEffect(() => {
    if (!socketClient || !enabled) return;

    // Server payload is always `{ id, nickname, message }` where `id` is the
    // sender's socket id assigned by the server — never client-supplied.
    const handleChatMessage = (payload: ChatMessagePayload) => {
      if (!payload || typeof payload.message !== "string") return;
      const id = typeof payload.id === "string" ? payload.id : "";
      const message = payload.message;
      let nickname =
        typeof payload.nickname === "string" && payload.nickname.trim()
          ? payload.nickname.trim()
          : "";
      if (!nickname && id === socketClient.id && charName) nickname = charName;
      if (!nickname && id) nickname = clientsRef.current?.[id]?.nickname?.trim() || "";
      if (!nickname) nickname = "Unknown";

      const receivedAt = Date.now();
      const messageKey = ++messageCounter.current;
      setChatLog((prev) =>
        [...prev, { messageKey, id, nickname, message, receivedAt }].slice(-MAX_CHAT_LOG)
      );

      if (!id) return;

      const expiresAt = Date.now() + CHAT_BUBBLE_MS;
      setChatBubbles((prev) => ({
        ...prev,
        [id]: { message, expiresAt },
      }));

      if (chatTimeouts.current[id]) {
        window.clearTimeout(chatTimeouts.current[id]);
      }

      chatTimeouts.current[id] = window.setTimeout(() => {
        delete chatTimeouts.current[id];
        setChatBubbles((prev) => {
          const entry = prev[id];
          if (!entry || entry.expiresAt !== expiresAt) return prev;
          const { [id]: _, ...rest } = prev;
          return rest;
        });
      }, CHAT_BUBBLE_MS);
    };

    socketClient.on(REALTIME_EVENTS.chatMessage, handleChatMessage);
    return () => {
      socketClient.off(REALTIME_EVENTS.chatMessage, handleChatMessage);
    };
  }, [charName, socketClient, enabled, roomId]);

  return {
    chatBubbles,
    chatInput,
    chatInputRef: chatInputRef as RefObject<HTMLInputElement | null>,
    chatLog,
    chatOpen,
    chatTyping,
    handleSendChat,
    setChatInput,
    setChatOpen,
    setChatTyping,
  };
}
