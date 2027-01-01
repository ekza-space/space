import { hasPublicMessage, playerTag } from "./mentions.mjs";
import { addressedToGuide, guideLanguage } from "./guideAddress.mjs";
import type { GuideClient } from "./guideClient";
import { language, tr } from "../../i18n";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ChatEntry } from "../../components/ChatPanel";
import { REALTIME_EVENTS } from "../../realtime/protocol";
import type { ChatMessagePayload, ChatReceipt, RealtimeSocket } from "../../realtime/protocol";
import type { ChatBubbleState, RemoteClients } from "../../world/types";

const CHAT_BUBBLE_MS = 5000;
const CHAT_ACK_MS = 8000;
export const kittenId = "ekza:kitten";
type PendingChat = { input: string; guide: boolean; socketId?: string };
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
  guide?: GuideClient;
};

export function useWorldChat({
  socketClient,
  charName,
  clients,
  enabled = true,
  roomId,
  guide: guideClient,
}: UseWorldChatOptions) {
  const guideEnabled = !!guideClient;
  const [chatOpen, setChatOpen] = useState(false);
  const [chatView, setChatView] = useState<"room" | "quiet" | "history">("room");
  const [unread, setUnread] = useState(false);
  const senders = useRef(new Map<string, string>());
  useLayoutEffect(() => {
    if (!chatOpen || !guideEnabled) setChatView("room");
    if (chatOpen && chatView === "room") setUnread(false);
  }, [chatOpen, chatView, guideEnabled]);
  const [chatInput, updateInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatFailure, setChatFailure] = useState("");
  const [awaitingGuide, setAwaitingGuide] = useState(false);
  const questionId = useRef<string | undefined>(undefined);
  const waitForGuide = useCallback((id?: string) => {
    questionId.current = id;
    setAwaitingGuide(!!id);
  }, []);
  const visit = useRef("");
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
    if (attempt.guide) waitForGuide(result.messageId);
    updateInput(current => current === attempt.input ? "" : current);
    setChatFailure("");
  }, [waitForGuide]);
  const [chatLog, setChatLog] = useState<ChatEntry[]>([]);
  const recentGuide = useRef(new Set<string>());
  const pendingReceipts = useRef(new Set<string>());
  // Acknowledge only after the initiating client has committed the entry.
  useEffect(() => {
    if (!socketClient?.connected || !pendingReceipts.current.size) return;
    for (const entry of chatLog) {
      if (typeof entry.messageKey !== "string" || !pendingReceipts.current.delete(entry.messageKey)) continue;
      socketClient.emit(REALTIME_EVENTS.guideReceived, { reply_id: entry.messageKey });
    }
  }, [socketClient, chatLog]);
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

  const handleSendChat = async () => {
    if (!socketClient?.connected || !enabled || pending.current) return;
    const message = chatInput.trim();
    if (!hasPublicMessage(message)) return;

    const nickname = charName.trim() || tr("Unknown");
    const ask = guideEnabled && addressedToGuide(message);
    if (chatView !== "room" || (ask && awaitingGuide)) return;
    const attempt = { input: chatInput, socketId: socketClient.id, guide: ask };
    pending.current = attempt;
    setSending(true);
    setChatFailure("");
    setChatOpen(true);
    let guide;
    if (ask) {
      try {
        visit.current ||= crypto.randomUUID();
        const ticket = await guideClient.ticket(visit.current);
        guide = { ticket, lang: guideLanguage(message, language) };
      } catch {
        if (pending.current === attempt) {
          finish(attempt);
          setChatFailure(tr("Котик занят. Вопрос не отправлен. Попробуйте ещё раз."));
        }
        return;
      }
      if (pending.current !== attempt) return;
      if (!socketClient.connected || socketClient.id !== attempt.socketId) {
        finish(attempt, { ok: false, error: "wrong_room" });
        return;
      }
    }
    socketClient.timeout(CHAT_ACK_MS).emit(
      REALTIME_EVENTS.chatMessage, { message, nickname, roomId, guide },
      (error, result) => finish(attempt, error ? undefined : result)
    );
  };

  useLayoutEffect(() => {
    if (pending.current?.guide) {
      pending.current = null;
      setSending(false);
    }
    waitForGuide(undefined);
    visit.current = "";
  }, [guideEnabled, waitForGuide]);

  const failedReply = useCallback((id: string) => {
    if (questionId.current !== id) return;
    waitForGuide();
    setChatFailure(tr("Вопрос уже в чате. Котик пока не ответил."));
  }, [waitForGuide]);

  useEffect(() => {
    // Listen before sending. A rejection can immediately follow the ACK.
    if (!guideEnabled || !socketClient) return;
    const unavailable = (event: {roomId: string; replyTo: string}) => {
      if (event.roomId === roomId) failedReply(event.replyTo);
    };
    socketClient.on(REALTIME_EVENTS.guideUnavailable, unavailable);
    return () => { socketClient.off(REALTIME_EVENTS.guideUnavailable, unavailable); };
  }, [socketClient, guideEnabled, failedReply, roomId]);

  useEffect(() => {
    const id = questionId.current;
    if (!id) return;
    const timer = window.setTimeout(() => failedReply(id), 25_000);
    return () => window.clearTimeout(timer);
  }, [awaitingGuide, failedReply]);

  useLayoutEffect(() => {
    setChatOpen(false);
    setChatTyping(false);
    updateInput("");
    setSending(false);
    setChatFailure("");
    setChatLog([]);
    senders.current.clear();
    setUnread(false);
    recentGuide.current.clear();
    pendingReceipts.current.clear();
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
    // socket ID or reserved guide ID assigned by the server.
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
      const fromGuide = guideEnabled && id === kittenId;
      if (fromGuide && payload.messageId) {
        const seen = recentGuide.current;
        if (seen.has(payload.messageId)) return;
        seen.add(payload.messageId);
        if (seen.size > MAX_CHAT_LOG) seen.delete(seen.values().next().value!);
        if (payload.guideReceipt && payload.replyTo && payload.replyTo === questionId.current) {
          pendingReceipts.current.add(payload.messageId);
        }
      }
      if (fromGuide && payload.replyTo === questionId.current) waitForGuide();
      const names = senders.current;
      if (!fromGuide && payload.messageId) {
        names.set(payload.messageId, nickname);
        if (names.size > MAX_CHAT_LOG) names.delete(names.keys().next().value!);
      }
      const to = fromGuide && payload.replyTo ? names.get(payload.replyTo) : undefined;
      const entry: ChatEntry = { messageKey, id, nickname, message, receivedAt };
      if (fromGuide) entry.guide = { action: payload.action, to };
      setChatLog((prev) => [...prev, entry].slice(-MAX_CHAT_LOG));
      if ((!chatOpen || chatView !== "room") && id !== socketClient.id) setUnread(true);

      if (!id) return;

      const expiresAt = Date.now() + CHAT_BUBBLE_MS;
      setChatBubbles((prev) => ({
        ...prev,
        [id]: { message: to ? playerTag(to) + ", " + message : message, expiresAt },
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
  }, [charName, socketClient, enabled, roomId, finish, guideEnabled, waitForGuide, chatOpen, chatView]);

  return {
    awaitingGuide,
    sending,
    chatFailure,
    chatBubbles,
    chatInput,
    chatInputRef: chatInputRef as RefObject<HTMLInputElement | null>,
    chatLog,
    chatOpen,
    chatView,
    setChatView,
    unread,
    chatTyping,
    handleSendChat,
    setChatInput,
    setChatOpen,
    setChatTyping,
  };
}
