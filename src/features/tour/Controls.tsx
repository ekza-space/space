import { useEffect, useRef, useState } from "react";
import { words } from "./content";
import type { useGuide } from "./bridge";

const paths = {
  right: "M4 12h16m-7-7 7 7-7 7",
  left: "M20 12H4m7-7-7 7 7 7",
  out: "M5 19 19 5M6 5h13v13",
  down: "m6 9 6 6 6-6",
  up: "M12 20V4m-7 7 7-7 7 7",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c-5.8 5-5.8 15 0 20 5.8-5 5.8-15 0-20Z",
  layers: "M2 7.5 12 2l10 5.5L12 13 2 7.5Zm0 4.5 10 5.5L22 12M2 16.5 12 22l10-5.5",
  menu: "M3 7h18M3 12h18M3 17h18",
  close: "M5 5l14 14M5 19 19 5",
  cube: "M12 1.5 21 6.7v10.6l-9 5.2-9-5.2V6.7l9-5.2Zm0 21V12L3 6.7m9 5.3 9-5.3",
  chat: "M20.7 14.8C22.7 8.3 18.6 3 12 3 6.6 3 2.5 6.9 2.5 12c0 2 .6 3.8 1.8 5.3l-1 4.2 4.8-1.6c5.4 2.1 11.1-.6 12.6-5.1ZM8 10.5h8M8 14h5",
  drag: "M2 12h20m-3-3 3 3-3 3M5 9l-3 3 3 3M12 2v20M9 5l3-3 3 3m-6 14 3 3 3-3",
};
export function Icon({ name, size = 19 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Portrait({ kitten }: { kitten: boolean }) {
  return <span aria-hidden="true" className={kitten ? "portrait" : "portrait orbit"} />;
}
export function Chat({
  index,
  kitten,
  guide,
  close,
  go,
}: {
  index: number;
  kitten: boolean;
  guide: ReturnType<typeof useGuide>;
  close: () => void;
  go: (stop: number) => void;
}) {
  const { lang, history, thinking, available, ask, suggested } = guide;
  const t = words[lang];
  const [value, set] = useState("");
  function send() {
    if (!thinking && value.trim()) {
      ask(value);
      set("");
    }
  }
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [history, thinking]);
  return (
    <section className="glass chat" role="dialog" aria-label={kitten ? t.ask : t.askOrbit}>
      <div className="chatHead">
        <Portrait kitten={kitten} />
        <div>
          {kitten ? "Orbit Kitten" : "Orbit"}<small>{thinking ? t.thinking : available ? t.online : t.offline}</small>
        </div>
        <button className="circle" aria-label={t.close} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <div className="messages" ref={log} role="log">
        <p>{kitten ? t.chatIntro : t.steps[0][2]}</p>
        {history.map((row, i) => (
          <p key={i} className={row.role}>
            {row.content}
          </p>
        ))}
        {thinking ? (
          <p>{t.thinking}</p>
        ) : suggested >= 0 && suggested !== index ? (
          <button className="suggest showStop" onClick={() => go(suggested)}>
            {t.nav[suggested]}
            <Icon name="right" size={17} />
          </button>
        ) : (
          <button className="suggest" onClick={() => ask(t.steps[index][3])}>
            {t.steps[index][3]} <Icon name="up" size={16} />
          </button>
        )}
      </div>
      <div className="compose" role="group" aria-label={kitten ? t.ask : t.askOrbit}>
        <input
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) send();
          }}
          value={value}
          onChange={(e) => set(e.target.value)}
          maxLength={500}
          placeholder={t.input}
          aria-label={t.input}
          autoComplete="off"
        />
        <button className="circle" onClick={send} disabled={thinking || !value.trim()} aria-label={t.send}>
          <Icon name="up" />
        </button>
      </div>
    </section>
  );
}
