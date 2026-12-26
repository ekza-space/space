import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import MobileControls from "../../components/MobileControls";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import type { GamePresence } from "../scenes/useSpaceGame";
import { numberTag, planetHash, planets, renderArt, type Stroke } from "./model";
import { orb } from "./orb";
import type { PlanetSession } from "./session";
import Painter from "./Painter";
import Furnish from "./Furnish";
import "./planets.css";

type Props = { session: PlanetSession; go: (hash: string) => void; presence: GamePresence; enabled: boolean };
const tint = (id: number) => {
  const [, a, b, c] = planets[id - 1];
  return { "--deep": "#" + a, "--light": "#" + b, "--ice": "#" + c } as CSSProperties;
};
function Preview({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    orb(ref.current!, id);
  }, [id]);
  return <canvas ref={ref} width={840} height={600} aria-hidden="true" />;
}
function clock(until: number, now: number) {
  const s = Math.min(3600, Math.max(0, Math.ceil((until - now) / 1000)));
  return numberTag(Math.floor(s / 60)) + ":" + numberTag(s % 60);
}
function Directory({ session, go }: Props) {
  const { rooms, busy, connected, notice } = useSyncExternalStore(session.subscribe, session.snapshot);
  const [picked, select] = useState<number>();
  const root = useRef<HTMLElement>(null);
  const mine = rooms.find((r) => r.mine);
  const id = picked ?? mine?.id ?? rooms.find((r) => !r.until)?.id ?? 1;
  const selected = rooms[id - 1];
  const free = rooms.filter((r) => !r.until).length;
  const enter = (n: number) => go(planetHash(n));
  const canRent = selected && !selected.until && !mine;
  return (
    <section ref={root} aria-label="Planet rooms" className="pr-ui pr-directory" style={tint(id)}>
      <div className="pr-wrap">
        <header className="pr-heading">
          <button className="pr-back" aria-label="Back to Portal Hall" onClick={() => go("")}>
            ←
          </button>
          <h1>Planet rooms</h1>
          <span>Demo</span>
          {mine && (
            <button className="pr-own" onClick={() => enter(mine.id)}>
              My room
            </button>
          )}
        </header>
        <div className="pr-layout">
          <article className="pr-hero">
            <div className="pr-planet">
              <Preview id={id} />
            </div>
            <div className="pr-title">
              <small>
                Planet {numberTag(id)} <b>·</b>{" "}
                {selected?.mine ? "Your studio" : selected?.until ? "Open to visitors" : "Art studio"}
              </small>
              <h2>{planets[id - 1][0]}</h2>
              <p>
                {selected?.mine
                  ? "Your wall is live. Invite friends or keep painting."
                  : selected?.until
                    ? "Explore this studio and its collection."
                    : mine
                      ? "You already have a rental. Visit any other planet."
                      : "Furnish a studio, paint a public wall and invite friends. Free for an hour, no wallet needed."}
              </p>
              <div className="pr-cta">
                {canRent && (
                  <button
                    className="pr-primary"
                    disabled={busy || !connected}
                    onClick={() => session.rent(id, () => enter(id))}
                  >
                    {busy ? "Renting…" : "Rent free · 1h"}
                  </button>
                )}
                <button
                  className={canRent ? "pr-secondary" : "pr-primary"}
                  disabled={busy || !connected || !selected}
                  onClick={() => enter(id)}
                >
                  {selected?.mine ? "Enter studio" : selected ? "Visit room" : "Checking rooms…"}
                </button>
              </div>
              <small className="pr-fine">
                {selected?.until
                  ? "Furniture and drawings clear when the rental ends."
                  : "One rental per browser. Everything clears at the end."}
              </small>
            </div>
          </article>
          <aside className="pr-collection">
            <header>
              <h2>Choose a planet</h2>
              <small>{rooms.length ? free + " available" : "Connecting…"}</small>
            </header>
            <button className="pr-learn" onClick={() => go("#radar")} aria-label="Play Parabola">
              <strong>∩　Parabola</strong><small>Math planet · Play ↗</small>
            </button>
            <div className="pr-grid">
              {planets.map(([name], i) => (
                <button
                  key={name}
                  style={tint(i + 1)}
                  aria-label={"Select " + name}
                  aria-pressed={id === i + 1}
                  onClick={() => {
                    select(i + 1);
                    if (root.current && root.current.scrollTop > 0) root.current.scrollTop = 0;
                  }}
                >
                  <i />
                  <span>
                    {name}
                    <small>
                      {rooms[i]?.mine
                        ? "Your room"
                        : rooms[i]?.until
                          ? "Visiting only"
                          : rooms[i]
                            ? "Available"
                            : "…"}
                    </small>
                  </span>
                  <b>{numberTag(i + 1)}</b>
                </button>
              ))}
            </div>
            <div className="pr-sale">
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path fill="#82fbe1" d="M6 3h17l-4 4H2z" />
                <path fill="#8cb6ff" d="M2 10h17l4 4H6z" />
                <path fill="#c8a5ff" d="M6 17h17l-4 4H2z" />
              </svg>
              <div>
                <h3>Planet sale in SOL · Coming soon</h3>
                <p>
                  The first planet sale on Solana will support development of Ekza Space. Demo rentals don’t
                  reserve a planet.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
      {(notice || !connected) && (
        <div className="pr-note" role="status">
          {notice || "Connecting to studios…"}
          {connected && <button onClick={session.retry}>Refresh</button>}
        </div>
      )}
    </section>
  );
}

function Gallery({ session, strokes }: { session: PlanetSession; strokes: Stroke[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    renderArt(canvas.current!, strokes);
  }, [strokes]);
  return (
    <section className="pr-editor" role="dialog" aria-label="View wall" aria-modal="true">
      <header>
        <button onClick={session.closeWall} aria-label="Close gallery">
          ×
        </button>
        <strong>
          {planets[session.id - 1][0]} <small>Public gallery · View only</small>
        </strong>
      </header>
      <div className="pr-paper">
        <canvas
          ref={canvas}
          aria-label="Public painting"
          width={960}
          height={540}
          style={{ cursor: "auto" }}
        />
      </div>
    </section>
  );
}

function Studio({ session, go, presence, enabled }: Props) {
  const { room, busy, panel, notice, connected, strokes } = useSyncExternalStore(
    session.subscribe,
    session.snapshot,
  );
  const [now, setNow] = useState(session.now);
  const [modal, show] = useState<"release" | "link">();
  const [copied, copy] = useState(false);
  const store = useEngineInputStore();
  const mobile = useIsMobileUi();
  const link = location.origin + "/space/1" + planetHash(session.id);
  const time = room?.until ? clock(room.until, now) : "";
  const canAct = connected && !busy && !!room;
  useEffect(() => {
    if (!room?.until) return;
    setNow(session.now());
    const timer = setInterval(() => setNow(session.now()), 1000);
    return () => clearInterval(timer);
  }, [session, room?.until]);
  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [store, panel, modal]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || panel === "edit" || panel === "furnish" || busy) return;
      if (panel === "view") {
        session.closeWall();
        return;
      }
      if (modal) show(undefined);
      else go("#planets");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, panel, busy, modal, session]);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pr-ui pr-studio" style={tint(session.id)}>
      {panel === "furnish" ? (
        <Furnish session={session} time={time} />
      ) : panel === "view" ? (
        <Gallery session={session} strokes={strokes} />
      ) : panel === "edit" ? (
        <Painter session={session} time={time} />
      ) : (
        <>
          <header className="pr-top">
            <button aria-label="Back to planets" className="pr-back" onClick={() => go("#planets")}>
              ←
            </button>
            <div>
              <strong>{planets[session.id - 1][0]}</strong>
              <small>
                {!connected
                  ? "Connecting…"
                  : room?.mine
                    ? "Your studio · " + time
                    : room?.until
                      ? "Visiting · " + time
                      : "Free demo"}
                {presence.status === "online" && " · " + presence.players + " online"}
              </small>
            </div>
            <button
              onClick={() => {
                copy(false);
                show("link");
              }}
            >
              Invite
            </button>
          </header>
          <div className="pr-tools">
            {room?.mine ? (
              <>
                <button disabled={!canAct} className="pr-primary" onClick={session.furnish}>
                  Furnish
                </button>
                <button disabled={!canAct} onClick={session.openWall}>
                  Paint wall
                </button>
                <button disabled={!canAct} onClick={() => show("release")}>
                  End rental
                </button>
              </>
            ) : room?.until ? (
              <>
                <span>View only</span>
                {!!strokes.length && <button onClick={session.openWall}>View wall</button>}
              </>
            ) : (
              <button
                disabled={!canAct}
                className="pr-primary"
                onClick={() => session.rent(session.id, () => {})}
              >
                {room ? "Rent free · 1h" : "Opening studio…"}
              </button>
            )}
          </div>
          {mobile && <MobileControls controlsEnabled={enabled && !modal} />}
          {(notice || presence.status === "failed" || presence.status === "offline") && !modal && (
            <div className="pr-note">
              {notice || "Studio offline"}{" "}
              <button onClick={connected ? session.retry : presence.retry}>Retry</button>
            </div>
          )}
          {modal && (
            <div className="pr-dialog" role="dialog" aria-modal="true">
              <div>
                {modal === "release" ? (
                  <>
                    <h2>End your rental?</h2>
                    <p>
                      This clears the drawing and furniture immediately and frees the room for someone else.
                    </p>
                    <button onClick={() => show(undefined)}>Cancel</button>
                    <button
                      disabled={!canAct || !room?.mine}
                      onClick={() => session.release(room!.revision, () => go("#planets"))}
                    >
                      Clear and release
                    </button>
                    {notice && <p role="alert">{notice}</p>}
                  </>
                ) : (
                  <>
                    <h2>Visit {planets[session.id - 1][0]}</h2>
                    <p>
                      Visitors can walk around the studio. Only the renter can decorate. This link always
                      opens the current studio, even after a new rental.
                    </p>
                    <input
                      ref={input}
                      aria-label="Studio link"
                      value={link}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                    <button onClick={() => show(undefined)}>Close</button>
                    <button
                      className="pr-primary"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(link);
                          copy(true);
                        } catch {
                          input.current?.focus();
                          input.current?.select();
                        }
                      }}
                    >
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
export default function Hud(props: Props) {
  useEffect(() => {
    if (props.session.id) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.go("");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [props.session, props.go]);
  return props.session.id ? <Studio {...props} /> : <Directory {...props} />;
}
