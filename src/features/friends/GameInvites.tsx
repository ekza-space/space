import { useEffect, useRef, useState } from "react";
import { tr } from "../../i18n";
import { games, newDuel, type Destination, type Game, type Invitation } from "./invitations";
import type { FriendSession, Person } from "./session";
import { useFriends } from "./Friends";
import "./invitations.css";

const titles = { duel: tr("Битва башен"), nightshift: "Nightshift", life: tr("Game of Life") };
const details = {
  duel: tr("1v1 · Take turns attacking and defending"),
  life: tr("Co-op · Grow a colony on the public field"),
  nightshift: tr("2v2 · Private lobby, four players needed"),
};

function Mark({ game }: { game: Game }) {
  return <span className="sf-mark" data-game={game} aria-hidden="true">
    <svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor">
      {game === "duel" ? <>
        <path d="M3 9h3v3h3V9h3v7l-1 1 1 9H3l1-9-1-1zM20 6h3v3h3V6h3v7l-1 1 1 12h-9l1-12-1-1z"/>
        <path d="M12 6q6-6 10-2" stroke="currentColor" fill="none" strokeWidth="2" strokeDasharray="2 2"/>
      </> : game === "life" ? [1,5,6,7,8].map(n => <rect key={n} x={2+n%3*9} y={3+Math.floor(n/3)*9} width="8" height="8" rx="2"/>)
        : <><path d="M22 3a13 13 0 1 0 7 19A12 12 0 0 1 22 3Z"/><path d="m24 7 1.5 4.5L30 13l-4.5 1.5L24 19l-1.5-4.5L18 13l4.5-1.5z"/></>}
    </svg>
  </span>;
}

function Countdown({ until }: { until: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick(t => t + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.min(120, Math.max(0, Math.ceil((until - Date.now()) / 1000)));
  return <time>{Math.floor(s/60)}:{String(s%60).padStart(2,"0")}</time>;
}

export function GameNotice({ clear }: { clear: () => void }) {
  const { data, declined, start, session } = useFriends();
  const invite = data?.games?.find(g => !g.sent);
  const peer = data?.friends.find(f => f.tag === (declined || invite?.tag));
  useEffect(() => {
    const timer = window.setTimeout(clear, declined ? 5500 : 12000);
    return () => clearTimeout(timer);
  }, [declined, invite?.id, clear]);
  if (!peer || !session) return null;
  return <aside className="sf-incoming" role="status">
    {declined ? <span>{tr("@{0} declined the invitation", peer.handle)}</span> : invite &&
      <button onClick={() => start?.("requests")}>
        <Mark game={invite.game}/>
        <span><bdi>{tr("@{0} wants to play", peer.handle)}</bdi><strong>{titles[invite.game]} →</strong></span>
      </button>}
    <button aria-label={tr("Close")} onClick={clear}>×</button>
  </aside>;
}

type PlayProps = {
  session: FriendSession;
  nickname: string;
  player: Person;
  disabled: boolean;
  enter: (target: Destination) => void;
  back: () => void;
};

export function PlayPicker({ session, nickname, player, disabled, enter, back }: PlayProps) {
  const [waiting, wait] = useState<Game>();
  const [problem, fail] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => controller.current?.abort(), []);
  const begin = async (game: Game) => {
    if (waiting || disabled) return;
    wait(game);
    fail(false);
    session.clearError();
    const ctl = controller.current = new AbortController();
    try {
      let target: Destination;
      let discard: (() => void) | undefined;
      if (game === "nightshift") {
        const { prepareNightshift, discardNightshift } = await import("../game-portals/partyArena");
        ctl.signal.throwIfAborted();
        const arena = await prepareNightshift(nickname, ctl.signal);
        discard = () => discardNightshift(arena);
        target = { game, arena };
      } else target = game === "duel" ? newDuel() : { game };
      if (ctl.signal.aborted) return discard?.();
      ctl.signal.addEventListener("abort", () => discard?.(), { once: true });
      session.act({ op: "play", tag: player.tag, ...target }, () => {
        if (ctl.signal.aborted) return session.leaveGame();
        // Transfer the existing host seat only after delivery was acknowledged.
        controller.current = undefined;
        enter(target);
      }, () => {
        discard?.();
        if (!ctl.signal.aborted) wait(undefined);
      });
    } catch {
      if (!ctl.signal.aborted) { fail(true); wait(undefined); }
    }
  };
  return <div className="sf-picker">
    <button className="sf-back" onClick={back}>← {tr("Friends")}</button>
    <h3>{tr("Play with @{0}", player.handle)}</h3>
    <p>{tr("Choose a game to invite your friend and enter. They have two minutes to join.")}</p>
    {problem && <p role="alert">{tr("Could not open a private lobby. Try again.")}</p>}
    {games.map(game => <button key={game} className="sf-tile" data-game={game}
      disabled={disabled || !!waiting} onClick={() => void begin(game)}>
      <Mark game={game}/>
      <span><strong>{titles[game]}</strong><small>{details[game]}</small></span>
      <b aria-hidden="true">{waiting === game ? "…" : "↗"}</b>
    </button>)}
  </div>;
}

export function InviteCard({ invite, player, until, enter }: {
  invite: Invitation; player: Person; until: number; enter: (target: Destination) => void;
}) {
  const { session, stale, pending } = useFriends();
  const node = useRef<HTMLDivElement>(null);
  if (!session) return null;
  const disabled = !!pending || !!stale || until <= Date.now();
  const invitation = invite.id;
  return <div className="sf-card" ref={node}>
    <div><Mark game={invite.game}/><span><strong>{titles[invite.game]}</strong>
      <small><bdi>{invite.sent ? tr("Waiting for @{0}", player.handle) : tr("@{0} wants to play", player.handle)}</bdi></small>
    </span><Countdown until={until}/></div>
    <small>{details[invite.game]}</small>
    <div className="sf-actions">
      <button disabled={disabled} onClick={() => session.act({ op: invite.sent ? "cancel_game" : "decline_game", invitation })}>
        {invite.sent ? tr("Cancel") : tr("Decline")}
      </button>
      {!invite.sent && <button className="sf-primary" disabled={disabled} onClick={() =>
        session.act({ op: "join_game", invitation }, (_, target) => { if (node.current && target) enter(target); })}>
        {tr("Join game")} ↗
      </button>}
    </div>
  </div>;
}
