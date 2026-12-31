import type { GuideClient } from "../features/chat/guideClient";
import { KITTEN_AVATAR } from "../features/avatar/defaultAvatars";
import { addressedToGuide, stripAddress } from "../features/chat/guideAddress.mjs";
import { PlayerNameLink } from "../features/profile/PlayerLinks";
import "./ChatPanel.css";
import { tr } from "../i18n";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

const History =
  import.meta.env.MODE === "guest" ? null : lazy(() => import("../features/chat/GuideHistory"));

const destinations = new Map([
  ["map", tr("Map")],
  ["games", tr("Games")],
  ["planets", tr("Планеты")],
  ["forest", tr("Fablewood")],
  ["nightshift", "Nightshift"],
  ["garden", tr("Сад мыслей")],
  ["chess", tr("Chess club")],
  ["piano", tr("Grand piano")],
  ["compute", tr("Серверная")],
  ["servers", tr("Servers")],
]);

if (import.meta.env.MODE === "characters") destinations.set("characters", tr("Студия героев"));

function GuideBadge() {
  return (
    <strong className="guide-badge">
      <img alt="" src={KITTEN_AVATAR.thumbnail} width="26" height="26" />
      {tr("Orbit Kitten")} · {tr("Guide")}
    </strong>
  );
}

export type ChatEntry = {
  guide?: { action?: string; to?: string };
  messageKey: string | number;
  id: string;
  nickname: string;
  message: string;
  receivedAt: number;
};

type ChatPanelProps = {
  selfId?: string;
  guide?: { api: GuideClient; talk: (suggestion?: string) => void; waiting: boolean; follow: (action: string) => void };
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
  guide,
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
  const [archive, showArchive] = useState(false);
  const hasGuide = !!guide;
  const asking = hasGuide && addressedToGuide(input);
  const canSend =
    hasConnection &&
    !sending &&
    (asking ? !guide.waiting && stripAddress(input).length > 0 : input.trim().length > 0);
  useEffect(() => {
    if (!hasGuide || !open) showArchive(false);
  }, [open, hasGuide]);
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
  }, [open, log.length, archive]);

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
      data-guide={hasGuide}
      onPointerDown={(e) => {
        if (guide && e.target instanceof Element && e.target.closest("button")) e.preventDefault();
      }}
    >
      <header>
        <strong>{archive ? tr("Мои беседы с котиком") : tr("Chat")}</strong>
        <span className="chat-dot" data-online={hasConnection} />
        {selfId && !archive && <PlayerNameLink id={selfId} name={tr("Мой профиль")} />}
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
      {archive && History && guide ? (
        <Suspense fallback={null}>
          <History api={guide.api} back={() => showArchive(false)} />
        </Suspense>
      ) : (
        <>
          <div
            ref={scrollContainerRef}
            className="chat-scroll"
            role="log"
            onScroll={() => {
              const el = scrollContainerRef.current;
              if (el) shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
          >
            {renderedLog.length === 0 &&
              (guide ? (
                <div className="guide-intro">
                  <GuideBadge />
                  <p>{tr("Мяу! Заглянем к кому-нибудь в гости или найдём тебе игру?")}</p>
                  {(!input || (asking && !stripAddress(input))) && (
                    <div>
                      {[
                        tr("Как зайти в комнату?"),
                        tr("Где собирать грибы?"),
                        tr("Как общаться в чате?"),
                      ].map((prompt) => (
                        <button
                          type="button"
                          className="guide-chip"
                          key={prompt}
                          onClick={() => guide.talk(prompt)}
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p>{tr("No messages yet.")}</p>
              ))}
            {renderedLog.map((entry) =>
              entry.guide && guide ? (
                <article className="guide-reply" key={entry.messageKey}>
                  <GuideBadge />
                  {entry.guide.to && (
                    <small>
                      {" "}
                      → <bdi>{entry.guide.to}</bdi>
                    </small>
                  )}
                  <div>
                    <bdi>{entry.message}</bdi>
                  </div>
                  {entry.guide.action && destinations.has(entry.guide.action) && (
                    <button
                      className="guide-chip"
                      type="button"
                      onClick={() => {
                        if (entry.guide?.action) guide.follow(entry.guide.action);
                      }}
                    >
                      {destinations.get(entry.guide.action)} →
                    </button>
                  )}
                </article>
              ) : (
                <article key={entry.messageKey}>
                  <time>{entry.timeLabel}</time>
                  <PlayerNameLink id={entry.id} name={entry.nickname} />: <bdi>{entry.message}</bdi>
                </article>
              )
            )}
            <div ref={bottomAnchorRef} />
          </div>
          {guide && (
            <div className="guide-actions">
              <button
                type="button"
                aria-pressed={asking}
                disabled={sending}
                onClick={() => (asking ? onInputChange(stripAddress(input)) : guide.talk())}
              >
                {tr("@Котик")}
                {asking ? " ×" : ""}
              </button>
              {guide.waiting && <span role="status">{tr("Котик думает…")}</span>}
              <button
                type="button"
                onClick={() => {
                  inputRef?.current?.blur();
                  showArchive(true);
                }}
              >
                {tr("История")}
              </button>
            </div>
          )}
          {asking && (
            <p className="guide-note">
              {import.meta.env.MODE === "characters"
                ? tr("Видно всему залу. Беседы с котиком храним 30 дней для анализа.")
                : tr("Вопрос и ответ видны всему залу. Space хранит их 30 дней для анализа. Для ответа Kepos может использовать видеокарту владельца Ekza.")}
            </p>
          )}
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
        </>
      )}
    </section>
  );
}
