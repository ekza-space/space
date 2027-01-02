import { FriendsButton } from "../friends/Friends";
import { homeHash } from "../my-space/model";
import { tr } from "../../i18n";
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
    <section ref={root} aria-label={tr("Planet rooms")} className="pr-ui pr-directory" style={tint(id)}>
      <div className="pr-wrap">
        <header className="pr-heading">
          <button className="pr-back" aria-label={tr("Back to Portal Hall")} onClick={() => go("")}>
            ←
          </button>
          <h1>{tr("Planet rooms")}</h1>
          <span>{tr("Demo")}</span>
          {mine && (
            <button className="pr-own" onClick={() => enter(mine.id)}>
              {tr("My room")}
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
                {tr("Planet")} {numberTag(id)} <b>·</b>{" "}
                {selected?.mine ? tr("Your studio") : selected?.until ? tr("Open to visitors") : tr("Art studio")}
              </small>
              <h2>{planets[id - 1][0]}</h2>
              <p>
                {selected?.mine
                  ? tr("Your wall is live. Invite friends or keep painting.")
                  : selected?.until
                    ? tr("Explore this studio and its collection.")
                    : mine
                      ? tr("You already have a rental. Visit any other planet.")
                      : tr("Furnish a studio, paint a public wall and invite friends. Free for an hour, no wallet needed.")}
              </p>
              <div className="pr-cta">
                {canRent && (
                  <button
                    className="pr-primary"
                    disabled={busy || !connected}
                    onClick={() => session.rent(id, () => enter(id))}
                  >
                    {busy ? tr("Renting…") : tr("Rent free · 1h")}
                  </button>
                )}
                <button
                  className={canRent ? "pr-secondary" : "pr-primary"}
                  disabled={busy || !connected || !selected}
                  onClick={() => enter(id)}
                >
                  {selected?.mine ? tr("Enter studio") : selected ? tr("Visit room") : tr("Checking rooms…")}
                </button>
              </div>
              <small className="pr-fine">
                {selected?.until
                  ? tr("Furniture and drawings clear when the rental ends.")
                  : tr("One rental per browser. Everything clears at the end.")}
              </small>
            </div>
          </article>
          <aside className="pr-collection">
            <header>
              <h2>{tr("Choose a planet")}</h2>
              <small>{rooms.length ? free + " available" : tr("Connecting…")}</small>
            </header>
            <button className="pr-learn" onClick={() => go("#duel")} aria-label={tr("Play Tower Duel")}>
              <strong>{tr("∩ Parabola")}</strong><small>{tr("Tower Duel 3D ↗")}</small>
            </button>
            <div className="pr-grid">
              {planets.map(([name], i) => (
                <button
                  key={name}
                  style={tint(i + 1)}
                  aria-label={(tr("Select") + " ") + name}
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
                        ? tr("Your room")
                        : rooms[i]?.until
                          ? tr("Visiting only")
                          : rooms[i]
                            ? tr("Available")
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
                <h3>{tr("Planet sale in SOL · Coming soon")}</h3>
                <p>
                  {tr("The first planet sale on Solana will support development of Ekza Space. Demo rentals don’t reserve a planet.")}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
      {(notice || !connected) && (
        <div className="pr-note" role="status">
          {notice || tr("Connecting to studios…")}
          {connected && <button onClick={session.retry}>{tr("Refresh")}</button>}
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
    <section className="pr-editor" role="dialog" aria-label={tr("View wall")} aria-modal="true">
      <header>
        <button onClick={session.closeWall} aria-label={tr("Close gallery")}>
          ×
        </button>
        <strong>
          {planets[session.id - 1][0]} <small>{tr("Public gallery · View only")}</small>
        </strong>
      </header>
      <div className="pr-paper">
        <canvas
          ref={canvas}
          aria-label={tr("Public painting")}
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
  const home = session.invite;
  const back = home ? "" : "#planets";
  const link = location.origin + "/space/1" + (home ? homeHash(home) : planetHash(session.id));
  const failed = presence.status === "failed" || presence.status === "offline" || presence.status === "superseded";
  const unavailable = session.visit
    ? tr("This island is closed to visits.")
    : home && presence.status === "failed"
    ? tr("This invitation is unavailable. Ask your friend for the link again.")
    : tr("Space is reconnecting. Please retry.");
  const time = room?.until ? clock(room.until, now) : "";
  const canAct = connected && !busy && !!room;
  const status = !connected ? tr("Connecting…")
    : home ? (room?.mine ? tr("Saved on server") : tr("View only"))
    : room?.mine ? tr("Your studio ·") + " " + time
    : room?.until ? tr("Visiting ·") + " " + time
    : tr("Free demo");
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
      else go(back);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, panel, busy, modal, session, back]);
  useEffect(() => {
    if (home && !room?.mine) show(undefined);
  }, [home, room?.mine]);
  const input = useRef<HTMLInputElement>(null);
  if (home && (!room || (session.visit && failed))) return (
    <div className="pr-ui pr-dialog">
      <div>
        <h2>{tr("My Space")}</h2>
        <p role="status">{notice || (failed ? unavailable : tr("Opening your space…"))}</p>
        <button onClick={() => go("")}>{tr("Back to Portal Hall")}</button>
        {(failed || notice) && <button className="pr-primary" onClick={presence.status === "online" ? session.retry : presence.retry}>{tr("Retry")}</button>}
      </div>
    </div>
  );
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
            <button aria-label={home ? tr("Back to Portal Hall") : tr("Back to planets")} className="pr-back" onClick={() => go(back)}>
              ←
            </button>
            <div>
              <strong>{home ? (room?.mine ? tr("My Space") : tr("Visiting only")) : planets[session.id - 1][0]}</strong>
              <small>
                {status}
                {presence.status === "online" && " · " + presence.players + (" " + tr("online"))}
              </small>
            </div>
            {home && <FriendsButton/>}
            {home && !room?.mine ? (
              <button onClick={() => go("#my-space")}>{tr("My Space")}</button>
            ) : <button
              onClick={() => {
                copy(false);
                show("link");
              }}
            >
              {tr("Invite")}
            </button>}
          </header>
          {(!home || room?.mine || !!strokes.length) && <div className="pr-tools">
            {room?.mine ? (
              <>
                <button disabled={!canAct} className="pr-primary" onClick={session.furnish}>
                  {tr("Furnish")}
                </button>
                <button disabled={!canAct} onClick={session.openWall}>
                  {tr("Paint wall")}
                </button>
                {!home && <button disabled={!canAct} onClick={() => show("release")}>
                  {tr("End rental")}
                </button>}
              </>
            ) : home || room?.until ? (
              <>
                {!home && <span>{tr("View only")}</span>}
                {!!strokes.length && <button onClick={session.openWall}>{tr("View wall")}</button>}
              </>
            ) : (
              <button
                disabled={!canAct}
                className="pr-primary"
                onClick={() => session.rent(session.id, () => {})}
              >
                {room ? tr("Rent free · 1h") : tr("Opening studio…")}
              </button>
            )}
          </div>}
          {mobile && <MobileControls controlsEnabled={enabled && !modal} />}
          {(notice || failed) && !modal && (
            <div className="pr-note">
              {notice || (home ? unavailable : tr("Studio offline"))}{" "}
              <button onClick={presence.status === "online" ? session.retry : presence.retry}>{tr("Retry")}</button>
            </div>
          )}
          {modal && (
            <div className="pr-dialog" role="dialog" aria-modal="true">
              <div>
                {modal === "release" ? (
                  <>
                    <h2>{tr("End your rental?")}</h2>
                    <p>
                      {tr("This clears the drawing and furniture immediately and frees the room for someone else.")}
                    </p>
                    <button onClick={() => show(undefined)}>{tr("Cancel")}</button>
                    <button
                      disabled={!canAct || !room?.mine}
                      onClick={() => session.release(room!.revision, () => go("#planets"))}
                    >
                      {tr("Clear and release")}
                    </button>
                    {notice && <p role="alert">{notice}</p>}
                  </>
                ) : (
                  <>
                    <h2>{home ? tr("Invite friends") : tr("Visit") + " " + planets[session.id - 1][0]}</h2>
                    <p>
                      {home
                        ? tr("Anyone with the link can visit, even when you’re away. Only you can save changes. Share it with people you trust.")
                        : tr("Visitors can walk around the studio. Only the renter can decorate. This link always opens the current studio, even after a new rental.")}
                    </p>
                    <input
                      ref={input}
                      aria-label={home ? tr("Invitation link") : tr("Studio link")}
                      value={link}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                    <button onClick={() => show(undefined)}>{tr("Close")}</button>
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
                      {copied ? tr("Copied") : tr("Copy link")}
                    </button>
                    {home && typeof navigator.share === "function" && (
                      <button className="pr-primary" onClick={async () => {
                        try {
                          await navigator.share({ title: "Ekza · My Space", url: link });
                        } catch (error) {
                          if (!(error instanceof DOMException && error.name === "AbortError")) input.current?.select();
                        }
                      }}>{tr("Share")}</button>
                    )}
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
