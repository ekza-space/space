import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import type { Direction, Input } from "./contract";
import type { ArcadeSession } from "./session";
import { GameIcon } from "./GameIcon";
import { formatRecord } from "./records";
import "./arcade.css";

const keys: Record<string, Direction | "action"> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowDown: "down",
  KeyS: "down",
  ArrowRight: "right",
  KeyD: "right",
  Space: "action",
};
const arrows: Direction[] = ["left", "up", "down", "right"];
function Pads({ session }: { session: ArcadeSession }) {
  const round = session.round!;
  const lanes = round.controls === "lanes";
  const input = (key: Input) => session.input(key);
  return (
    <div className="arc-pads" data-lanes={lanes}>
      {(lanes ? arrows.filter((k) => k === "left" || k === "right") : arrows).map((direction) => (
        <button
          key={direction}
          className={"arc-" + direction}
          aria-label={"Move " + direction}
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.preventDefault();
              input(direction);
            }
          }}
          onClick={(e) => {
            if (e.detail === 0) input(direction);
          }}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 15 12 8 19 15" />
          </svg>
        </button>
      ))}
      {round.action && (
        <button
          className="arc-primary arc-act"
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.preventDefault();
              input("action");
            }
          }}
          onClick={(e) => {
            if (e.detail === 0) input("action");
          }}
        >
          {round.action}
        </button>
      )}
    </div>
  );
}

type Props = { session: ArcadeSession; leave: () => void; library: () => void; enabled: boolean };
export default function ArcadeHud({ session, leave, library, enabled }: Props) {
  const { phase, status, best, local, attempt } = useSyncExternalStore(session.subscribe, session.snapshot);
  const { game, round } = session;
  const store = useEngineInputStore();
  const slot = useRef<HTMLDivElement>(null);
  const playing = phase === "playing",
    finished = phase === "won" || phase === "lost";
  useLayoutEffect(() => {
    const frame = slot.current!;
    const measure = () => {
      session.viewport = frame.getBoundingClientRect();
    };
    const resize = new ResizeObserver(measure);
    resize.observe(frame);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
      session.viewport = undefined;
    };
  }, [session, phase]);
  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [store, phase, attempt]);
  useEffect(() => {
    if (!enabled) session.pause();
  }, [session, enabled]);
  useEffect(() => {
    const pause = () => session.pause();
    const key = (e: KeyboardEvent) => {
      if (!enabled || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        if (!e.repeat) {
          if (playing) session.pause();
          else leave();
        }
        return;
      }
      if (e.repeat && (round?.controls === "pads" || e.code === "Space")) return;
      if ((e.code === "Enter" || e.code === "Space") && (e.target as HTMLElement)?.closest?.("button")) return;
      if (!playing && (e.code === "Enter" || e.code === "Space") && !e.repeat) {
        e.preventDefault();
        if (finished) session.reset(true);
        else session.play();
        return;
      }
      const command = keys[e.code];
      if (!playing || !command) return;
      e.preventDefault();
      session.input(command);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", pause);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [session, round, enabled, playing, finished, leave]);

  const format = (value: number) => formatRecord(game, value);
  const play = () => {
    if (!enabled) return;
    if (finished) session.reset(true);
    else session.play();
  };
  return (
    <section
      className="arc-ui"
      aria-label={game.name}
      data-phase={phase}
      style={{ "--accent": game.accent } as CSSProperties}
    >
      <div className="arc-bar">
        <div className="arc-group">
          <button aria-label="Back to Portal Hall" onClick={leave}>
            ←<span> Hall</span>
          </button>
          <button aria-label="All games" onClick={library}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
              {[1, 11].flatMap((x) =>
                [1, 11].map((y) => <rect x={x} y={y} key={x + "-" + y} width="6" height="6" rx="1.5" />),
              )}
            </svg>
            <span> Games</span>
          </button>
        </div>
        <h1>
          <GameIcon game={game} />
          {game.name}
        </h1>
        <div className="arc-group">
          {playing && (
            <button aria-label="Pause game" onClick={() => session.pause()}>
              Ⅱ
            </button>
          )}
          <button
            aria-label="Restart game"
            disabled={!enabled || !round}
            onClick={(e) => {
              e.currentTarget.blur();
              session.reset(true);
            }}
          >
            ↻
          </button>
        </div>
      </div>
      <div className="arc-caption" aria-live="polite">
        {finished && status ? (
          <strong>
            {phase === "won" ? "✦ Complete!" : "Round over"}　{status.counter}
          </strong>
        ) : playing && status ? (
          <>
            <strong>{status.counter}</strong>
            <span>{status.instruction}</span>
          </>
        ) : (
          <span>{phase === "unavailable" ? "Game unavailable" : game.description}</span>
        )}
      </div>
      <div className="arc-viewport" ref={slot} />
      <div className="arc-bottom">
        {playing ? (
          <>
            <div className="arc-help">
              {round?.controls === "lanes" ? "← → to move" : "WASD or tap the board"}
              {round?.action ? " · Space to " + round.action.toLowerCase() : ""}
            </div>
            <Pads session={session} />
          </>
        ) : (
          <div className="arc-card">
            <div role="status">
              <strong>
                {phase === "won" && status?.record !== undefined
                  ? format(status.record)
                  : phase === "lost"
                    ? "Try again?"
                    : phase === "paused"
                      ? "Paused"
                      : phase === "ready"
                        ? "Ready?"
                        : phase === "loading"
                          ? "Loading…"
                          : "Could not load"}
              </strong>
              <small>
                {best === undefined
                  ? game.unit === "moves"
                    ? "Fewest moves"
                    : "Quick play"
                  : "Best " + format(best)}
                {!local && " · Session only"}
              </small>
            </div>
            {phase === "unavailable" ? (
              <button onClick={() => void session.load()}>Retry</button>
            ) : (
              <button className="arc-primary" disabled={!enabled || !round} onClick={play}>
                {finished ? "Play again" : phase === "paused" ? "Resume" : "Play"}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
