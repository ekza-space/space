import { useMemo } from "react";

export type ChatEntry = {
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
  onInputFocusChange?: (focused: boolean) => void;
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
  onInputFocusChange,
}: ChatPanelProps) {
  const hasMessage = input.trim().length > 0;

  const renderedLog = useMemo(() => {
    return log.map((entry) => ({
      ...entry,
      timeLabel: new Date(entry.receivedAt).toLocaleTimeString(
        [],
        TIME_FORMAT_OPTIONS
      ),
    }));
  }, [log]);

  return (
    <div className="fixed bottom-4 left-4 z-30 w-80 max-w-[90vw]">
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="self-start rounded-lg border border-gray-800 bg-black/60 px-3 py-2 text-xs font-semibold text-white/90 backdrop-blur backdrop-filter transition-colors hover:bg-black/75 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
          aria-label={open ? "Hide chat" : "Show chat"}
          title={open ? "Hide chat" : "Show chat"}
        >
          {open ? "Hide chat" : "Show chat"}
        </button>

        {open && (
          <div className="rounded-2xl border border-gray-800 bg-black/70 p-3 text-white shadow-xl backdrop-blur backdrop-filter">
            <div className="max-h-60 overflow-y-auto pr-1 text-xs">
              {renderedLog.length === 0 ? (
                <div className="text-white/60">No messages yet.</div>
              ) : (
                renderedLog.map((entry, index) => (
                  <div key={`${entry.receivedAt}-${index}`} className="mb-2">
                    <div className="text-white/70">
                      {entry.timeLabel}
                    </div>
                    <div className="text-white">
                      {entry.nickname}: {entry.message}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (hasConnection && hasMessage) {
                  onSend();
                }
              }}
            >
              <input
                type="text"
                value={input}
                onChange={(event) => onInputChange(event.target.value)}
                onFocus={() => onInputFocusChange?.(true)}
                onBlur={() => onInputFocusChange?.(false)}
                placeholder={hasConnection ? "Type a message..." : "Connecting..."}
                className="flex-1 rounded-lg border border-gray-700 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30"
                maxLength={200}
                disabled={!hasConnection}
              />
              <button
                type="submit"
                disabled={!hasConnection || !hasMessage}
                className="rounded-lg border border-gray-700 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Send
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
