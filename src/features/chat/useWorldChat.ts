import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ChatEntry } from "../../components/ChatPanel";
import { REALTIME_EVENTS } from "../../realtime/protocol";
import type { RealtimeSocket } from "../../realtime/protocol";
import type { ChatBubbleState, RemoteClients } from "../../world/types";

const CHAT_BUBBLE_MS = 5000;
const MAX_CHAT_LOG = 200;

type NormalizedChatMessage = {
  id: string;
  nickname: string;
  message: string;
};

type UseWorldChatOptions = {
  socketClient: RealtimeSocket | null;
  charName: string;
  clients: RemoteClients;
};

const pickMessageText = (payload: Record<string, any>) => {
  const message = payload.message ?? payload.text ?? payload.body ?? payload.msg;
  return typeof message === "string" ? message : null;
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

  for (const candidate of candidates) {
    if (candidate == null || candidate === "") continue;
    const senderId = String(candidate).trim();
    if (senderId) return senderId;
  }

  return "";
};

export function useWorldChat({
  socketClient,
  charName,
  clients,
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
  const clientsRef = useRef<RemoteClients>({});
  const lastLocalChatRef = useRef<{ message: string; sentAt: number } | null>(
    null
  );

  useEffect(() => {
    clientsRef.current = clients;
  }, [clients]);

  const handleSendChat = () => {
    if (!socketClient) return;
    const message = chatInput.trim();
    if (!message) return;

    const nickname = charName.trim() || "Unknown";
    lastLocalChatRef.current = { message, sentAt: Date.now() };
    socketClient.emit(REALTIME_EVENTS.chatMessage, { message, nickname });
    setChatInput("");
    setChatOpen(true);
  };

  useEffect(() => {
    if (!socketClient) return;

    const matchesRecentLocal = (text: string) => {
      const local = lastLocalChatRef.current;
      if (!local) return false;
      const age = Date.now() - local.sentAt;
      return age >= 0 && age < 2000 && local.message === text;
    };

    const resolveIdByNickname = (nickname: string) => {
      const want = nickname.trim();
      if (!want) return "";
      const match = Object.entries(clientsRef.current || {}).find(
        ([, user]) => user.nickname?.trim() === want
      );
      return match ? match[0] : "";
    };

    const normalizeChatPayload = (payload: any): NormalizedChatMessage | null => {
      if (!payload) return null;

      if (typeof payload === "string") {
        if (matchesRecentLocal(payload) && socketClient.id) {
          return {
            id: socketClient.id,
            nickname: charName.trim() || "Unknown",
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

      if (!safeId && socketClient.id && matchesRecentLocal(message)) {
        safeId = socketClient.id;
      }
      if (!safeId && hasNickname) {
        safeId = resolveIdByNickname(safeNickname);
      }
      if (safeId && safeId === socketClient.id) {
        if (!hasNickname && charName) safeNickname = charName;
      } else if (!hasNickname && safeId) {
        const knownNickname = clientsRef.current?.[safeId]?.nickname;
        if (knownNickname?.trim()) safeNickname = knownNickname;
      }

      return { id: safeId, nickname: safeNickname, message };
    };

    const handleChatMessage = (...args: unknown[]) => {
      let payload = args[0];
      if (
        args.length >= 2 &&
        typeof args[0] === "string" &&
        typeof args[1] === "string" &&
        args[0] !== args[1]
      ) {
        const candidateId = args[0].trim();
        if (/^[\w-]{8,}$/.test(candidateId)) {
          payload = { id: candidateId, message: args[1] };
        }
      }

      const normalized = normalizeChatPayload(payload);
      if (!normalized) return;

      const { id, nickname, message } = normalized;
      const receivedAt = Date.now();
      setChatLog((prev) =>
        [...prev, { id, nickname, message, receivedAt }].slice(-MAX_CHAT_LOG)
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
      Object.values(chatTimeouts.current).forEach((timeoutId) => {
        window.clearTimeout(timeoutId);
      });
      chatTimeouts.current = {};
    };
  }, [charName, socketClient]);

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
