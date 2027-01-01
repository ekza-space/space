import type { GuideClient } from "../features/chat/guideClient";
import { KITTEN_AVATAR } from "../features/avatar/defaultAvatars";
import { addressedToGuide, stripAddress } from "../features/chat/guideAddress.mjs";
import { PlayerNameLink } from "../features/profile/PlayerLinks";
import "./ChatPanel.css";
import { tr } from "../i18n";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import ChatComposer from "../features/chat/ChatComposer";
import { addressedDraft, hasPublicMessage, playerTag, splitMention } from "../features/chat/mentions.mjs";
import type { RemoteClients } from "../world/types";
import type { RefObject } from "react";

const History = import.meta.env.MODE === "guest" ? null : lazy(() => import("../features/chat/GuideHistory"));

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

const QuietGuide =
  import.meta.env.MODE === "guest" ? null : lazy(() => import("../features/chat/QuietGuide"));

function Icon({ path }: { path: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
}

function PublicText({ message }: { message: string }) {
  const part = splitMention(message);
  return part ? (
    <>
      <bdi className="chat-tag">{part.tag}</bdi>, <bdi>{part.body}</bdi>
    </>
  ) : (
    <bdi>{message}</bdi>
  );
}

type View = "room" | "quiet" | "history";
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
  view: View;
  changeView: (view: View) => void;
  players: RemoteClients;
  unread: boolean;
  guide?: { api: GuideClient; waiting: boolean; follow: (action: string) => void };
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
  inputRef: RefObject<HTMLInputElement | null>;
  layout?: "default" | "mobile";
  embedded?: boolean;
};

const TIME_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
};

export default function ChatPanel({
  selfId,
  view,
  changeView,
  players,
  unread,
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
  const history = !!guide && view === "history";
  const quiet = !!guide && view === "quiet";
  const hasGuide = !!guide;
  const tags = useMemo(() => {
    if (!open || view !== "room") return [];
    const names = Object.entries(players)
      .filter(([id]) => id !== selfId)
      .map(([, peer]) => playerTag(peer.nickname ?? ""))
      .filter(Boolean);
    return [...new Set([...(hasGuide ? [tr("@Котик")] : []), ...names])];
  }, [players, selfId, hasGuide, open, view]);
  const focus = (focused: boolean) => {
    setTyping(focused);
    onInputFocusChange?.(focused);
  };
  const display = (target: View) => {
    inputRef.current?.blur();
    focus(false);
    changeView(target);
  };
  function address(tag: string, suggestion?: string) {
    if (sending) return;
    const draft = addressedDraft(suggestion ?? input, tag);
    if (draft !== null) onInputChange(draft);
    inputRef.current?.focus();
  }
  const destination = (action?: string) =>
    action && guide && destinations.has(action) ? (
      <button className="guide-chip chat-destination" type="button" onClick={() => guide.follow(action)}>
        {destinations.get(action)} →
      </button>
    ) : null;
  const asking = hasGuide && addressedToGuide(input);
  const canSend = hasConnection && !sending && hasPublicMessage(input) && (!asking || !guide.waiting);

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

    if (!open || view !== "room") {
      shouldAutoScrollRef.current = true;
      return;
    }

    const logLen = log.length;
    const prevLen = prevLogLenRef.current;
    prevLogLenRef.current = logLen;

    // Only scroll if the user is already near the bottom.
    if (!shouldAutoScrollRef.current) return;
    if (!bottomAnchorRef.current) return;

    const behavior: ScrollBehavior = !wasOpen ? "auto" : logLen > prevLen ? "smooth" : "auto";
    bottomAnchorRef.current.scrollIntoView({ block: "end", behavior });
  }, [open, log[log.length - 1]?.messageKey, view]);

  // Unmounting a focused input (map, route change) need not fire blur.
  useEffect(() => {
    if (!open) return;
    return () => {
      onInputFocusChange?.(false);
      setTyping(false);
    };
  }, [open, onInputFocusChange, view]);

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
      <button
        type="button"
        className="chat-show"
        data-chat-toggle=""
        data-unread={unread}
        onClick={onToggle}
        aria-label={unread ? tr("Чат, есть новые сообщения") : undefined}
      >
        {hasGuide ? tr("Общий чат") : tr("Show chat")}
      </button>
    );
  return (
    <section
      className={mobile ? "world-chat" : "world-chat " + desktop}
      aria-label={tr("Chat")}
      data-mobile={mobile}
      data-typing={typing}
      data-guide={hasGuide}
      data-view={view}
      onPointerDown={(event) => {
        // Blurring a mobile input moves the panel before the tap can complete.
        if (typing && event.target instanceof Element && event.target.closest("button"))
          event.preventDefault();
      }}
    >
      <header>
        {history || quiet ? (
          <>
            <button
              type="button"
              className="chat-icon"
              onClick={() => display("room")}
              data-unread={unread}
              aria-label={tr("В общий чат")}
              title={tr("В общий чат")}
            >
              <Icon path="M20 12H4m7-7-7 7 7 7" />
            </button>
            <strong>{history ? tr("История вопросов") : tr("Котик · Наедине")}</strong>
          </>
        ) : (
          <>
            <span className="chat-dot" data-online={hasConnection} />
            <strong>{tr("Общий чат")}</strong>
            {guide && QuietGuide && (
              <button type="button" className="chat-quiet" onClick={() => display("quiet")}>
                <Icon path="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3" />
                {tr("Наедине")}
              </button>
            )}
            {guide && History && (
              <button
                type="button"
                className="chat-icon"
                onClick={() => display("history")}
                title={tr("История вопросов")}
                aria-label={tr("История вопросов")}
              >
                <Icon path="M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2" />
              </button>
            )}
            {selfId && (
              <PlayerNameLink id={selfId} name={tr("Мой профиль")}>
                <Icon path="M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 20a8 7 0 0 1 16 0" />
              </PlayerNameLink>
            )}
          </>
        )}
        <button
          type="button"
          className="chat-icon chat-close"
          data-chat-toggle=""
          onClick={onToggle}
          aria-label={mobile ? tr("Close") : tr("Hide chat")}
        >
          <Icon path="M6 6l12 12M6 18 18 6" />
        </button>
      </header>
      {history && History && guide ? (
        <Suspense fallback={null}>
          <History api={guide.api} back={() => display("room")} />
        </Suspense>
      ) : quiet && QuietGuide ? (
        <Suspense fallback={null}>
          <QuietGuide inputRef={inputRef} focus={focus} destination={destination} />
        </Suspense>
      ) : (
        <>
          <div
            className="chat-scroll"
            role="log"
            ref={scrollContainerRef}
            onScroll={() => {
              const el = scrollContainerRef.current;
              if (el) shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
          >
            {!log.length &&
              (guide ? (
                <div className="guide-intro">
                  <button type="button" className="guide-badge" onClick={() => address(tr("@Котик"))}>
                    <img alt="" src={KITTEN_AVATAR.thumbnail} />
                    {tr("@Котик")}
                  </button>
                  <p>{tr("Я в общем чате! Позови меня через @ или выбери вопрос.")}</p>
                  {(!input || (asking && !stripAddress(input))) && (
                    <div>
                      {[tr("Как зайти в комнату?"), tr("Где собирать грибы?")].map((prompt) => (
                        <button
                          className="guide-chip"
                          key={prompt}
                          type="button"
                          onClick={() => address(tr("@Котик"), prompt)}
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
            {renderedLog.map((entry) => {
              const tag = entry.guide ? tr("@Котик") : playerTag(entry.nickname);
              return (
                <article
                  key={entry.messageKey}
                  className={entry.guide ? "chat-line guide-reply" : "chat-line"}
                >
                  <div className="chat-byline">
                    {entry.guide ? (
                      <button type="button" className="guide-badge" onClick={() => address(tag)}>
                        <img alt="" src={KITTEN_AVATAR.thumbnail} />
                        {tr("Orbit Kitten")}
                      </button>
                    ) : (
                      <PlayerNameLink id={entry.id} name={entry.nickname} />
                    )}
                    <time>{entry.timeLabel}</time>
                    {entry.id !== selfId && tag && (
                      <button
                        type="button"
                        className="chat-reply"
                        aria-label={tr("Ответить {0}", tag)}
                        title={tr("Ответить {0}", tag)}
                        disabled={sending || addressedDraft(input, tag) === null}
                        onClick={() => address(tag)}
                      >
                        <Icon path="M9 5l-6 6 6 6M3 11h10a8 8 0 0 1 8 8" />
                      </button>
                    )}
                  </div>
                  <div>
                    {entry.guide?.to && (
                      <>
                        <bdi className="chat-tag">{playerTag(entry.guide.to)}</bdi>,{" "}
                      </>
                    )}
                    {entry.guide ? <bdi>{entry.message}</bdi> : <PublicText message={entry.message} />}
                  </div>
                  {destination(entry.guide?.action)}
                </article>
              );
            })}
            <div ref={bottomAnchorRef} />
          </div>
          {guide?.waiting && (
            <div className="guide-wait" role="status">
              {tr("Котик думает…")}
            </div>
          )}
          {asking && (
            <p className="guide-note">
              {import.meta.env.MODE === "characters"
                ? tr("Видно всему залу. Беседы с котиком храним 30 дней для анализа.")
                : tr(
                    "Видно всему залу. Храним 30 дней для анализа. Ответ может обработать GPU владельца Ekza."
                  )}
            </p>
          )}
          {notice}
          <ChatComposer
            inputRef={inputRef}
            draft={input}
            update={onInputChange}
            focus={focus}
            submit={onSend}
            disabled={!hasConnection}
            sending={sending}
            canSend={canSend}
            tags={tags}
            guideShortcut={hasGuide && log.length > 0 && !asking}
          />
        </>
      )}
    </section>
  );
}
