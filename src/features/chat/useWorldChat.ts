import { tr } from "../../i18n";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ChatEntry } from "../../components/ChatPanel";
import { REALTIME_EVENTS } from "../../realtime/protocol";
import type { ChatMessagePayload, ChatReceipt, RealtimeSocket } from "../../realtime/protocol";
import type { ChatBubbleState, RemoteClients } from "../../world/types";

const CHAT_BUBBLE_MS = 5000;
const CHAT_ACK_MS = 8000;
type PendingChat = { input: string; socketId?: string };
const SEND_ERRORS = {
  rate_limited: tr("Sending too quickly. Wait a moment and try again."),
  wrong_room: tr("You left the room. Your message was not sent."),
  invalid_message: tr("Check your message and try again."),
  unconfirmed: tr("Delivery unconfirmed. Check the conversation before resending."),
};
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
  const [chatInput, updateInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatFailure, setChatFailure] = useState("");
  const pending = useRef<PendingChat | null>(null);
  const setChatInput = (text: string) => {
    updateInput(text);
    setChatFailure("");
  };
  const finish = useCallback((attempt: PendingChat, result?: ChatReceipt) => {
    if (pending.current !== attempt) return;
    pending.current = null;
    setSending(false);
    if (!result?.ok) {
      setChatFailure(SEND_ERRORS[result?.error ?? "unconfirmed"] ?? SEND_ERRORS.unconfirmed);
      return;
    }
    updateInput(current => current === attempt.input ? "" : current);
    setChatFailure("");
  }, []);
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
    if (!socketClient?.connected || !enabled || pending.current) return;
    const message = chatInput.trim();
    if (!message) return;

    const nickname = charName.trim() || tr("Unknown");
    const attempt = { input: chatInput, socketId: socketClient.id };
    pending.current = attempt;
    setSending(true);
    setChatFailure("");
    setChatOpen(true);
    socketClient.timeout(CHAT_ACK_MS).emit(
      REALTIME_EVENTS.chatMessage, { message, nickname, roomId },
      (error, result) => finish(attempt, error ? undefined : result)
    );
  };

  useLayoutEffect(() => {
    setChatOpen(false);
    setChatTyping(false);
    updateInput("");
    setSending(false);
    setChatFailure("");
    setChatLog([]);
    setChatBubbles({});
    return () => {
      pending.current = null;
      Object.values(chatTimeouts.current).forEach((timer) => window.clearTimeout(timer));
      chatTimeouts.current = {};
    };
  }, [roomId]);

  useEffect(() => {
    if (!socketClient || !enabled) {
      if (pending.current) finish(pending.current);
      return;
    }

    // Server payload is always `{ id, nickname, message }` where `id` is the
    // sender's socket id assigned by the server — never client-supplied.
    const handleChatMessage = (payload: ChatMessagePayload) => {
      if (!payload || typeof payload.message !== "string") return;
      const id = typeof payload.id === "string" ? payload.id : "";
      if (payload.roomId !== undefined && payload.roomId !== roomId) return;
      const message = payload.message;
      const attempt = pending.current;
      // Before chat acknowledgements the server still echoed successful sends.
      if (!payload.messageId && attempt && attempt.socketId === id && message === attempt.input.trim()) {
        finish(attempt, { ok: true, messageId: "" });
      }
      let nickname =
        typeof payload.nickname === "string" && payload.nickname.trim()
          ? payload.nickname.trim()
          : "";
      if (!nickname && id === socketClient.id && charName) nickname = charName;
      if (!nickname && id) nickname = clientsRef.current?.[id]?.nickname?.trim() || "";
      if (!nickname) nickname = tr("Unknown");

      const receivedAt = Date.now();
      const messageKey = payload.messageId ?? ++messageCounter.current;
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
  }, [charName, socketClient, enabled, roomId, finish]);

  return {
    sending,
    chatFailure,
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
