import { tr } from "../i18n";
import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";

export type ChatEntry = {
  messageKey: string | number;
  id: string;
  nickname: string;
  message: string;
  receivedAt: number;
};

type ChatPanelProps = {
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
  const canSend = hasConnection && !sending && input.trim().length > 0;
  const notice = chatFailure && (
    <div role="status" className="px-3 py-2 text-xs text-amber-200">{chatFailure}</div>
  );
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const prevLogLenRef = useRef<number>(0);
  const prevOpenRef = useRef(open);

  const renderedLog = useMemo(() => {
    return log.map((entry) => ({
      ...entry,
      timeLabel: new Date(entry.receivedAt).toLocaleTimeString(
        [],
        TIME_FORMAT_OPTIONS
      ),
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

    const behavior: ScrollBehavior =
      !wasOpen ? "auto" : logLen > prevLen ? "smooth" : "auto";
    bottomAnchorRef.current.scrollIntoView({ block: "end", behavior });
  }, [open, log.length]);

  if (layout === "mobile" && !open) {
    // On mobile we open chat from the HUD button, so don't render a clipped
    // "Show chat" toggle that competes for space.
    return null;
  }

  if (layout === "mobile") {
    return (
      <div
        className="fixed inset-x-0"
        style={{
          zIndex: 9200,
          top: "var(--app-top, 0px)",
          height: "var(--app-height, 100dvh)",
        }}
      >
        <button
          type="button"
          className="absolute inset-0 bg-black/55"
          onClick={onToggle}
          aria-label={tr("Close chat")}
        />

        <div
          className="absolute bottom-0 left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)] px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3"
          style={{ pointerEvents: "none" }}
        >
          <div
            className="pointer-events-auto flex flex-col rounded-2xl border border-gray-800 bg-black/80 text-white shadow-2xl backdrop-blur backdrop-filter"
            style={{
              height:
                "calc(var(--app-height, 100dvh) - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 24px)",
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-800 px-3 py-2">
              <div className="text-sm font-semibold text-white/90">{tr("Chat")}</div>
              <button
                type="button"
                onClick={onToggle}
                className="rounded-lg border border-gray-700 bg-white/10 px-3 py-2 text-xs font-semibold text-white/90"
              >
                {tr("Close")}
              </button>
            </div>

            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3 py-3 text-xs"
              onScroll={() => {
                const el = scrollContainerRef.current;
                if (!el) return;
                const distanceFromBottom =
                  el.scrollHeight - (el.scrollTop + el.clientHeight);
                shouldAutoScrollRef.current = distanceFromBottom < 80;
              }}
            >
              {renderedLog.length === 0 ? (
                <div className="text-white/60">{tr("No messages yet.")}</div>
              ) : (
                renderedLog.map((entry) => (
                  <div
                    key={entry.messageKey}
                    className="mb-2"
                  >
                    <div className="text-white/70">{entry.timeLabel}</div>
                    <div className="text-white">
                      {entry.nickname}: {entry.message}
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomAnchorRef} />
            </div>

            {notice}
            <form
              className="flex items-center gap-2 border-t border-gray-800 px-3 py-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (canSend) {
                  onSend();
                }
              }}
            >
              <input
                type="text"
                value={input}
                ref={inputRef}
                onChange={(event) => onInputChange(event.target.value)}
                onFocus={() => onInputFocusChange?.(true)}
                onBlur={() => onInputFocusChange?.(false)}
                placeholder={hasConnection ? tr("Type a message...") : tr("Connecting...")}
                className="min-w-0 flex-1 rounded-lg border border-gray-700 bg-black/50 px-3 py-3 text-base text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30"
                maxLength={200}
                disabled={!hasConnection}
                readOnly={sending}
              />
              <button
                type="submit"
                disabled={!canSend}
                className="rounded-lg border border-gray-700 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? tr("Sending…") : tr("Send")}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={[
        embedded ? "w-full" : "fixed bottom-4 left-4 z-[2050] w-80 max-w-[90vw]",
      ].join(" ")}
    >
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="self-start rounded-lg border border-gray-800 bg-black/60 px-3 py-2 text-xs font-semibold text-white/90 backdrop-blur backdrop-filter transition-colors hover:bg-black/75 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
          data-chat-toggle=""
          aria-label={open ? tr("Hide chat") : tr("Show chat")}
          title={open ? tr("Hide chat") : tr("Show chat")}
        >
          {open ? tr("Hide chat") : tr("Show chat")}
        </button>

        {open && (
          <div className="rounded-2xl border border-gray-800 bg-black/70 p-3 text-white shadow-xl backdrop-blur backdrop-filter">
            <div
              ref={scrollContainerRef}
              className="max-h-60 overflow-y-auto overscroll-contain touch-pan-y pr-1 text-xs"
              onScroll={() => {
                const el = scrollContainerRef.current;
                if (!el) return;
                const distanceFromBottom =
                  el.scrollHeight - (el.scrollTop + el.clientHeight);
                shouldAutoScrollRef.current = distanceFromBottom < 80;
              }}
            >
              {renderedLog.length === 0 ? (
                <div className="text-white/60">{tr("No messages yet.")}</div>
              ) : (
                renderedLog.map((entry) => (
                  <div key={entry.messageKey} className="mb-2">
                    <div className="text-white/70">
                      {entry.timeLabel}
                    </div>
                    <div className="text-white">
                      {entry.nickname}: {entry.message}
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomAnchorRef} />
            </div>

            {notice}
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (canSend) {
                  onSend();
                }
              }}
            >
              <input
                type="text"
                value={input}
                ref={inputRef}
                onChange={(event) => onInputChange(event.target.value)}
                onFocus={() => onInputFocusChange?.(true)}
                onBlur={() => onInputFocusChange?.(false)}
                placeholder={hasConnection ? tr("Type a message...") : tr("Connecting...")}
                className="flex-1 rounded-lg border border-gray-700 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30"
                maxLength={200}
                disabled={!hasConnection}
                readOnly={sending}
              />
              <button
                type="submit"
                disabled={!canSend}
                className="rounded-lg border border-gray-700 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? tr("Sending…") : tr("Send")}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
