import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { tr } from "../../i18n";
import { AvatarInstance } from "../avatar/AvatarInstance";
import { ORBIT_AVATAR } from "../avatar/defaultAvatars";
import { useVerifiedAvatar } from "../ekza/useVerifiedAvatar";
import { canUseSkin, prepareSkin } from "./skin";
import { connectGame, type PortalGame } from "./portal";
import "./portal.css";

type Props = {
  game: PortalGame;
  avatar: string;
  nickname: string;
  report: (phase: "ready" | "loading") => void;
  leave: () => void;
};
type Status = "lobby" | "loading" | "match" | "error";

// A failed preview must never prevent entering or leaving the game.
class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Podium({ avatar }: { avatar: string }) {
  const url = useVerifiedAvatar(avatar);
  if (!url) return null;
  return (
    <div className="game-podium" aria-hidden="true">
      <PreviewBoundary key={url}>
        <Canvas
          camera={{ position: [0, 0, 3.8], fov: 34 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true }}
        >
          <ambientLight intensity={1.6} />
          <directionalLight position={[3, 5, 5]} intensity={2.2} />
          <directionalLight position={[-3, 4, -3]} intensity={3} color="#ffecae" />
          <Suspense fallback={null}>
            <AvatarInstance url={url} targetHeight={2} groundOffset={1} />
          </Suspense>
        </Canvas>
      </PreviewBoundary>
    </div>
  );
}

function Match({
  game,
  skin,
  onStatus,
  leave,
}: {
  game: PortalGame;
  skin: string;
  onStatus: (status: Status, applied?: boolean) => void;
  leave: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onStatus, leave });
  callbacks.current = { onStatus, leave };
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const frame = document.createElement("iframe");
    frame.title = game.title;
    frame.referrerPolicy = "no-referrer";
    frame.allow = "camera 'none'; microphone 'none'; geolocation 'none'";
    frame.sandbox.add("allow-scripts", "allow-same-origin");
    let disconnect: (() => void) | undefined;
    let ready = false;
    const fail = () => {
      if (!signal.aborted) callbacks.current.onStatus("error");
    };
    const timeout = window.setTimeout(fail, 150000);
    const model = prepareSkin(skin, signal).catch(() => null);
    async function open() {
      const manifest = await fetch(new URL("BUILD_INFO.json", new URL(game.entry, location.href)), {
        signal,
      });
      if (!manifest.ok || (await manifest.json()).ekzaGame !== 1) return fail();
      if (signal.aborted) return;
      frame.onerror = fail;
      frame.onload = () => {
        if (disconnect) return fail();
        void model
          .then((avatar) => {
            if (signal.aborted || !frame.contentWindow) return;
            disconnect = connectGame(game, frame.contentWindow, avatar, (event) => {
              if (signal.aborted) return;
              if (event.type === "exit") callbacks.current.leave();
              else if (event.type === "error") fail();
              else if (event.type === "ready" && !ready) {
                ready = true;
                window.clearTimeout(timeout);
                callbacks.current.onStatus("match", event.avatar);
              }
            });
          })
          .catch(fail);
      };
      frame.src = game.entry;
      host.current?.appendChild(frame);
    }
    void open().catch(fail);
    return () => {
      controller.abort();
      disconnect?.();
      window.clearTimeout(timeout);
      frame.remove();
    };
  }, [game, skin]);
  return <div className="game-frame" ref={host} />;
}

export default function GamePortal({ game, avatar, nickname, report, leave }: Props) {
  // Native shells watch room readiness on cold launch and foreground return.
  // The lobby is interactive before the optional WebAssembly download begins.
  useEffect(() => {
    report("ready");
    return () => report("loading");
  }, [report]);
  const [status, setStatus] = useState<Status>("lobby");
  const [skin, setSkin] = useState("");
  const [notice, setNotice] = useState(false);
  const supported = canUseSkin(avatar);
  const choice = supported ? avatar : ORBIT_AVATAR.url;
  const playing = status === "match";
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(false), 6000);
    return () => window.clearTimeout(id);
  }, [notice]);
  function start() {
    setSkin(choice);
    setStatus("loading");
  }
  return (
    <section className="game-portal" data-status={status} aria-label={game.title}>
      {(status === "loading" || playing) && (
        <Match
          game={game}
          skin={skin}
          leave={leave}
          onStatus={(next, applied) => {
            setStatus(next);
            setNotice(next === "match" && !applied);
          }}
        />
      )}
      {!playing && (
        <div className="game-landing" style={{ backgroundImage: 'url("' + game.stage + '")' }}>
          {status === "lobby" && <Podium avatar={choice} />}
          <a
            className="game-credit"
            href={game.credits}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={tr("Game credits and source")}
            title={tr("Game credits and source")}
          >
            ⓘ
          </a>
          <header>
            <h1>{game.title}</h1>
            <p>{tr(game.subtitle)}</p>
          </header>
          {status === "loading" && (
            <div className="game-loading" role="status">
              <i />
              {tr("Loading arena…")}
            </div>
          )}
          {status === "error" && (
            <div role="alert" className="game-error">
              <h2>{tr("Game unavailable")}</h2>
              <p>{tr("Check your connection and WebGL 2 support.")}</p>
              <button onClick={start}>{tr("Retry")}</button>
              <a href={game.standalone} target="_blank" rel="noopener noreferrer">
                {tr("Open {0} without my avatar", game.title)} ↗
              </a>
            </div>
          )}
          {status === "lobby" && (
            <footer>
              <p>{supported ? nickname : tr("This avatar stays in Space. Play as Orbit.")}</p>
              <button onClick={start}>
                <span aria-hidden="true">▶</span>
                {tr("Play")}
              </button>
            </footer>
          )}
        </div>
      )}
      {notice && (
        <p className="game-notice" role="status">
          {tr("Avatar unavailable. Playing as the class hero.")}
        </p>
      )}
      <button
        className="game-return"
        aria-label={tr("Back to Portal Hall")}
        title={tr("Back to Portal Hall")}
        onClick={leave}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 5l-7 7 7 7M4 12h16" />
        </svg>
        <span>{tr("Portal Hall")}</span>
      </button>
    </section>
  );
}
