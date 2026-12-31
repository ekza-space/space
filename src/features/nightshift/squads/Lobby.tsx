import { useEffect, useState } from "react";
import { tr } from "../../../i18n";
import { nightInvite, parseInvite } from "../../multiplayer/invite";
import type { JoinMode } from "../../multiplayer/link";
import { blocks, relay } from "../layout";
import type { Squads } from "./session";
import "./lobby.css";

const error: Record<string, string> = {
  missing: tr("Room not found. Check the invitation."),
  expired: tr("Your seat has expired."),
  replaced: tr("This seat is open in another session."),
  full: tr("All four seats are taken."),
  capacity: tr("No free rooms. Try again shortly."),
  started: tr("This match has already started."),
  version: tr("Reload to update Nightshift."),
  unavailable: tr("Team play is unavailable on this server."),
};
const team = (n: number) => (n === 0 ? tr("Tide") : tr("Ember"));
const outcome: Record<string, string> = {
  clear: tr("Squad eliminated"),
  link: tr("Uplink secured"),
  time: tr("Time up"),
  left: tr("Player left the match"),
};
export function Objective({ game }: { game: Squads }) {
  const f = game.frame;
  if (!f) return null;
  const me = game.link.slot;
  const lost = !f.players[me].hp;
  const peer = game.link.room?.seats[game.mate];
  const offline = game.link.room?.seats.find((s) => s && !s.online);
  const role = game.attacking ? tr("Capture") : tr("Defend");
  return (
    <>
      <div className="ns-sides">
        {[0, 1].map((n) => (
          <div key={n} data-team={n} data-own={n === game.team}>
            <strong>{team(n)}</strong>
            <i>
              {f.players.slice(n * 2, n * 2 + 2).map((p, i) => (
                <b key={i} data-up={!!p.hp} />
              ))}
            </i>
            <em>{f.score[n]}</em>
          </div>
        ))}
      </div>
      {f.countdown > 0 ? (
        <div className="ns-count">
          <small>
            {f.previous ? team(f.previous[0]) + " · " + outcome[f.previous[1]] : tr("First to two wins")}
          </small>
          <strong>{f.countdown}</strong>
          <b>{game.attacking ? tr("Hold the uplink for 3 seconds") : tr("Keep the uplink online")}</b>
          <span>
            {tr("Round {0}", f.round)}　/　{team(game.team)} · {role}
          </span>
        </div>
      ) : lost ? (
        <div className="ns-watch">{game.spectator ? tr("Watching {0}", peer?.name) : tr("Eliminated")}</div>
      ) : null}
      {offline && <div className="ns-disconnected">{tr("Waiting for {0} to reconnect", offline.name)}</div>}
    </>
  );
}
function Map() {
  return (
    <svg className="nl-map" viewBox="-25 -27 50 54" aria-hidden="true">
      <defs>
        <pattern id="nl-grid" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M4 0H0V4" stroke="#90d5db23" strokeWidth=".2" fill="none" />
        </pattern>
      </defs>
      <rect x="-24" y="-26" width="48" height="52" fill="url(#nl-grid)" />
      <path
        d="M0 19L-5 5 -5 -1 1 -6 0 -16"
        stroke="#60e1d6"
        strokeWidth=".34"
        fill="none"
        strokeDasharray=".6 .75"
      />
      {blocks.map((b, i) => (
        <rect
          key={i}
          x={b.x - b.w / 2}
          y={b.z - b.d / 2}
          width={b.w}
          height={b.d}
          fill={b.kind === "container" ? "#69828a" : "#43555e"}
          stroke="#91bfc2"
          strokeWidth=".09"
        />
      ))}
      <circle cx={0} cy={relay.z} r="3.5" fill="#ffbe2733" stroke="#ffba45" strokeWidth=".35" />
      <path d="M0 -18l2 2-2 2-2-2z" fill="#ffbe49" />
      {[-1, 1].map((i) => (
        <g key={i}>
          <circle cx={i * 2.65} cy="-16" r="1" fill="#ff754c" />
          <circle cx={i * 2} cy="19" r="1" fill="#64efe4" />
        </g>
      ))}
    </svg>
  );
}
function Instructions() {
  return (
    <div className="nl-plan">
      <div>
        <small>PIER 09</small>
        <span>02 × 02</span>
      </div>
      <Map />
      <p>
        {tr(
          "Hold the uplink for 3 seconds without defenders in the ring, or eliminate the other team. Switch sides each round. First to two wins.",
        )}
      </p>
    </div>
  );
}
function Invite({ code }: { code: string }) {
  const [copied, set] = useState(false);
  const [show, expand] = useState(false);
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => set(false), 2300);
      return () => clearTimeout(id);
    }
  }, [copied]);
  const url = location.origin + location.pathname + "#nightshift=" + code;
  return (
    <div className="nl-invite">
      <div>
        <small>{tr("Room code")}</small>
        <code>{code}</code>
      </div>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set(true);
          } catch {
            expand(true);
          }
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" width="17" height="17">
          <rect x="8" y="8" width="13" height="13" rx="2" />
          <path d="M5 16H3V3h13v2" />
        </svg>
        {copied ? tr("Copied") : tr("Copy invite")}
      </button>
      {show && (
        <input autoFocus readOnly aria-label={tr("Invite link")} onFocus={(e) => e.target.select()} value={url} />
      )}
    </div>
  );
}
type Props = {
  game: Squads;
  nickname: string;
  hash: string;
  back: () => void;
  sound: () => void;
  start: () => void;
  paused: boolean;
};
export function Lobby({ game, nickname, hash, back, sound, start, paused }: Props) {
  const link = game.link;
  const { room, status } = link;
  const [name, rename] = useState(nickname);
  const [code, edit] = useState("");
  const [confirm, ask] = useState(false);
  useEffect(() => {
    ask(false);
  }, [room?.phase, paused]);
  const begin = (mode: JoinMode) => {
    sound();
    const target = parseInvite(code) || nightInvite(code.slice(code.indexOf("#")));
    if (mode === "join" && !target) return;
    link.open(mode, name, mode === "join" ? (target ?? undefined) : undefined);
  };
  const connecting = status === "connecting" || status === "reconnecting";
  const result = room?.result;
  const match = room?.phase === "match";
  const me = room?.seats[link.slot];
  const ready = room?.seats.filter((s) => s?.ready).length ?? 0;
  const filled = room?.seats.filter(Boolean).length ?? 0;
  const menu = status === "menu" || status === "failed";
  const stop = () => {
    link.status === "menu" ? back() : game.close();
  };
  return (
    <div className="nl">
      <div className="nl-shell">
        <div className="nl-head">
          <button
            onClick={() => {
              if (match && status !== "failed") ask(true);
              else stop();
            }}
          >
            ←　{menu ? tr("Back") : tr("Leave")}
          </button>
          <small>
            NIGHTSHIFT <b>/</b> PIER 09
          </small>
        </div>
        <div className="nl-deck">
          <div className="nl-main">
            <small className="nl-tag">
              {room && !menu ? (room.private ? tr("Friends only") : tr("Quick match")) : tr("Team play")}　/　2 × 2
            </small>
            <h2>
              {menu
                ? tr("Squad lobby")
                : connecting
                  ? tr("Connecting")
                  : result
                    ? result.winner === game.team
                      ? tr("Victory")
                      : tr("Defeat")
                    : match
                      ? tr("Match in progress")
                      : tr("Squads")}
            </h2>
            {menu ? (
              <>
                {link.error && <p role="alert">{error[link.error] ?? tr("Connection lost. Try again.")}</p>}
                <label>
                  {tr("Call sign")}
                  <input
                    maxLength={20}
                    autoComplete="off"
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                    placeholder={tr("Guest")}
                  />
                </label>
                <div className="nl-pair">
                  <button className="nl-action" onClick={() => begin("quick")}>
                    {tr("Quick match")}
                  </button>
                  <button onClick={() => begin("private")}>{tr("Create private room")}</button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    begin("join");
                  }}
                >
                  <label>{tr("Join friends")}</label>
                  <div>
                    <input
                      aria-label={tr("Code or invite link")}
                      maxLength={250}
                      placeholder={tr("Code or invite link")}
                      autoComplete="off"
                      value={code}
                      onChange={(e) => edit(e.target.value)}
                    />
                    <button disabled={!parseInvite(code) && !nightInvite(code.slice(code.indexOf("#")))}>
                      {tr("Join")}
                    </button>
                  </div>
                </form>
                {status === "failed" && nightInvite(hash) && (
                  <button onClick={() => link.open("join", name, nightInvite(hash)!)}>{tr("Try again")}</button>
                )}
              </>
            ) : connecting || !room ? (
              <p role="status">
                {status === "reconnecting" ? tr("Reconnecting to your seat…") : tr("Finding a room…")}
              </p>
            ) : (
              <>
                <div className="nl-caption">
                  <span>
                    {result
                      ? outcome[result.reason]
                      : match
                        ? tr("The match keeps running while this menu is open.")
                        : tr("{0}/4 players · {1} ready", filled, ready)}
                  </span>
                </div>
                <div className="nl-squads">
                  {[0, 1].map((n) => (
                    <div key={n} data-team={n}>
                      <div className="nl-team">
                        <b>{team(n)}</b>
                        <strong>
                          {result?.score[n] ?? game.frame?.score[n] ?? (n === 0 ? tr("Attack") : tr("Defend"))}
                        </strong>
                      </div>
                      {room.seats.slice(n * 2, n * 2 + 2).map((p, i) => (
                        <div key={i} className="nl-seat" data-me={n * 2 + i === link.slot} data-ready={p?.ready}>
                          <i>{String(n * 2 + i + 1).padStart(2, "0")}</i>
                          <div>
                            <bdi>{p?.name || tr("Open seat")}</bdi>
                            <span>
                              {n * 2 + i === link.slot ? tr("You") + " · " : ""}
                              {p
                                ? !p.online
                                  ? tr("Offline")
                                  : p.swap
                                    ? tr("Swap requested")
                                    : p.ready
                                      ? tr("Ready to play")
                                      : match
                                        ? tr("In play")
                                        : result
                                          ? ""
                                          : tr("Waiting")
                                : ""}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                {match ? (
                  <>
                    {confirm ? (
                      <div className="nl-confirm">
                        <p>{tr("Leaving gives the other team the match.")}</p>
                        <div className="nl-pair">
                          <button onClick={() => ask(false)}>{tr("Cancel")}</button>
                          <button onClick={stop}>{tr("Leave match")}</button>
                        </div>
                      </div>
                    ) : (
                      <button className="nl-action" onClick={start}>
                        {tr("Resume")}
                      </button>
                    )}
                  </>
                ) : result ? (
                  <button className="nl-action" onClick={() => link.control("again")}>
                    {tr("Rematch")}
                  </button>
                ) : (
                  <>
                    <Invite code={link.invite} />
                    <div className="nl-pair">
                      <button onClick={() => link.control("switch")}>
                        {me?.swap ? tr("Cancel swap") : tr("Switch sides")}
                      </button>
                      <button
                        className="nl-action"
                        aria-pressed={me?.ready}
                        onClick={() => {
                          sound();
                          link.control("ready");
                        }}
                      >
                        {me?.ready ? tr("Not ready") : tr("I’m ready")}
                      </button>
                    </div>
                    <p className="nl-tip">
                      {me?.swap
                        ? tr("A player on the other team must also choose Switch sides.")
                        : tr("The match starts when all four players are ready.")}
                    </p>
                  </>
                )}
              </>
            )}
          </div>
          <Instructions />
        </div>
      </div>
    </div>
  );
}
