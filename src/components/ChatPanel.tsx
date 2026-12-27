import { PlayerNameLink } from "../features/profile/PlayerLinks";
import "./ChatPanel.css";
import { tr } from "../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

export type ChatEntry = {
  messageKey: string | number;
  id: string;
  nickname: string;
  message: string;
  receivedAt: number;
};

type ChatPanelProps = {
  selfId?: string;
  open: boolean;
  onToggle: () => void;
  log: ChatEntry[];
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  hasConnection: boolean;
  sending: boolean;
  chatFailure: string;
  onInputFocusChange?: (focused: boolean) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  layout?: "default" | "mobile";
  embedded?: boolean;
};

const TIME_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
};

export default function ChatPanel({
  selfId,
  open,
  onToggle,
  log,
  input,
  onInputChange,
  onSend,
  hasConnection,
  sending,
  chatFailure,
  onInputFocusChange,
  inputRef,
  layout = "default",
  embedded = false,
}: ChatPanelProps) {
  const [typing, setTyping] = useState(false);
  const canSend = hasConnection && !sending && input.trim().length > 0;
  const notice = chatFailure && (
    <div role="status" className="px-3 py-2 text-xs text-amber-200">
      {chatFailure}
    </div>
  );
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const prevLogLenRef = useRef<number>(0);
  const prevOpenRef = useRef(open);

  const renderedLog = useMemo(() => {
    return log.map((entry) => ({
      ...entry,
      timeLabel: new Date(entry.receivedAt).toLocaleTimeString([], TIME_FORMAT_OPTIONS),
    }));
  }, [log]);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (!open) return;

    const logLen = log.length;
    const prevLen = prevLogLenRef.current;
    prevLogLenRef.current = logLen;

    // Only scroll if the user is already near the bottom.
    if (!shouldAutoScrollRef.current) return;
    if (!bottomAnchorRef.current) return;

    const behavior: ScrollBehavior = !wasOpen ? "auto" : logLen > prevLen ? "smooth" : "auto";
    bottomAnchorRef.current.scrollIntoView({ block: "end", behavior });
  }, [open, log.length]);

  // Unmounting a focused input (map, route change) need not fire blur.
  useEffect(() => {
    if (!open) return;
    return () => {
      onInputFocusChange?.(false);
      setTyping(false);
    };
  }, [open, onInputFocusChange]);

  useEffect(() => {
    if (!typing) return;
    const release = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest(".world-chat")) inputRef?.current?.blur();
    };
    document.addEventListener("pointerdown", release, true);
    return () => document.removeEventListener("pointerdown", release, true);
  }, [typing, inputRef]);

  const desktop = embedded ? "w-full" : "fixed bottom-4 left-4 z-[2050] w-80 max-w-[90vw]";
  const mobile = layout === "mobile";
  if (!open)
    return mobile ? null : (
      <button type="button" className="chat-show" data-chat-toggle="" onClick={onToggle}>
        {tr("Show chat")}
      </button>
    );
  return (
    <section
      className={mobile ? "world-chat" : "world-chat " + desktop}
      aria-label={tr("Chat")}
      data-mobile={mobile}
      data-typing={typing}
    >
      <header>
        <strong>{tr("Chat")}</strong>
        <span className="chat-dot" data-online={hasConnection} />
        {selfId && <PlayerNameLink id={selfId} name={tr("Мой профиль")} />}
        <button
          type="button"
          className="chat-close"
          data-chat-toggle=""
          onClick={onToggle}
          aria-label={mobile ? tr("Close") : tr("Hide chat")}
        >
          ×
        </button>
      </header>
      <div
        ref={scrollContainerRef}
        className="chat-scroll"
        role="log"
        onScroll={() => {
          const el = scrollContainerRef.current;
          if (el) shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {renderedLog.length === 0 && <p>{tr("No messages yet.")}</p>}
        {renderedLog.map((entry) => (
          <article key={entry.messageKey}>
            <time>{entry.timeLabel}</time>
            <PlayerNameLink id={entry.id} name={entry.nickname} />: <bdi>{entry.message}</bdi>
          </article>
        ))}
        <div ref={bottomAnchorRef} />
      </div>
      {notice}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSend) return;
          onSend();
          inputRef?.current?.blur();
        }}
      >
        <input
          type="text"
          value={input}
          ref={inputRef}
          onChange={(event) => onInputChange(event.target.value)}
          onFocus={() => {
            setTyping(true);
            onInputFocusChange?.(true);
          }}
          onBlur={() => {
            setTyping(false);
            onInputFocusChange?.(false);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          placeholder={hasConnection ? tr("Type a message...") : tr("Connecting...")}
          aria-label={tr("Type a message...")}
          maxLength={200}
          disabled={!hasConnection}
          readOnly={sending}
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={sending ? tr("Sending…") : tr("Send")}
          onPointerDown={(e) => e.preventDefault()}
        >
          {sending ? (
            "…"
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 3 22 12 3 21l3-9zm3 9h15" />
            </svg>
          )}
        </button>
      </form>
    </section>
  );
}
