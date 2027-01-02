import { useEffect, useRef, useState } from "react";
import { FriendsIcon, useFriends } from "../friends/Friends";
import { frameDocument } from "../../experiences/loader";
import { SandboxGame } from "../../experiences/sandbox";
import { language, tr } from "../../i18n";
import { LearningGame } from "./LearningGame";
import { discardNightshift, enterNightshift } from "./partyArena";
import { fetchGame, type ApprovedGame } from "./registry";
import { birdBridge } from "./birdBridge";
import { streamBirds } from "./birdFlock";
import { birdLaunchData, isBirdVerse, readBirdSave } from "./birdJournal";
import type { GameRoute } from "./route";
import { gameFetch, localMirror } from "./source";
import "./published.css";

type Props = {
  route: GameRoute;
  // A curated child destination has a direct exit and no external links.
  childPortal?: { back: string };
  nickname: string;
  report: (phase: "ready" | "loading") => void;
  leave: () => void;
  openBirds?: () => void;
};

function saveSlot(entry: ApprovedGame, trails: boolean) {
  const key = "ekza.portal.v1:" + entry.releaseId;
  let saved: unknown = null;
  try { saved = isBirdVerse(entry) ? readBirdSave(entry) : JSON.parse(localStorage.getItem(key) || "null"); }
  catch { /* Optional local saves. */ }
  return {
    saved: birdLaunchData(entry, saved, trails),
    save: (snapshot: unknown) => localStorage.setItem(key, JSON.stringify(birdLaunchData(entry, snapshot))),
  };
}

async function prepare(id: string, signal: AbortSignal, kids: boolean, trails = false) {
  const { entry, bytes } = await fetchGame(id, signal, gameFetch, kids);
  signal.throwIfAborted();
  const arena = import.meta.env.MODE !== "guest" && entry.id === "nightshift" && entry.source === "ekza-space/nightshift";
  return { ...frameDocument(bytes), entry, arena, slot: entry.app ? undefined : saveSlot(entry, trails), course: entry.app ? { ...entry, app: entry.app } : undefined };
}

export default function PublishedGame({ route, nickname, report, leave, childPortal, openBirds }: Props) {
  const kids = !!childPortal;
  const info = useRef<HTMLDialogElement>(null);
  const { start, session, closeSquad } = useFriends();
  const friends = useRef(session);
  friends.current = session;
  const [lobby, setLobby] = useState("");
  const arena = useRef<ReturnType<typeof enterNightshift> | undefined>(undefined);
  useEffect(() => () => {
    arena.current?.close();
    arena.current = undefined;
  }, []);
  const exit = () => {
    if (route.invite) discardNightshift(route.invite);
    if (game && isBirdVerse(game.entry) && openBirds) openBirds();
    else leave();
  };
  const [game, setGame] = useState<Awaited<ReturnType<typeof prepare>>>();
  const [phase, setPhase] = useState<"opening" | "ready" | "error">("opening");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    report("ready");
    return () => report("loading");
  }, [report]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = window.setTimeout(() => {
      controller.abort();
      setPhase("error");
    }, 60_000);
    void prepare(route.id, signal, kids, route.trails).then(result => {
      if (!signal.aborted) setGame(result);
    }).catch(() => {
      if (!signal.aborted) setPhase("error");
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [route.id, route.trails, attempt, kids]);

  // The last place can be taken while the friends picker is already open.
  useEffect(() => {
    if (game?.arena && !lobby) closeSquad?.();
  }, [game?.arena, lobby, closeSquad]);

  // The host owns the seat across iframe retries. If nobody retries, release it.
  useEffect(() => {
    if (phase !== "error" || !arena.current) return;
    setLobby("");
    const timer = window.setTimeout(() => {
      arena.current?.close();
      arena.current = undefined;
      friends.current?.leaveGame();
    }, 90_000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const back = childPortal?.back ?? (game && isBirdVerse(game.entry) && openBirds
    ? tr("Bird library")
    : game?.arena || route.id === "nightshift" ? tr("Back to Portal Hall") : tr("К списку игр"));
  return <section className="published-game" data-phase={phase} aria-label={game?.entry.title || route.id}>
    {game?.course && phase !== "error" && <LearningGame html={game.html}
      entry={game.course} onExit={leave} onStatus={setPhase} />}
    {game?.slot && phase !== "error" && <SandboxGame
      html={game.html} {...game.slot} onExit={exit} onStatus={setPhase}
      context={{
        language,
        arena: game.arena ? { name: nickname, invite: arena.current?.invite || route.invite || "", shareUrl: location.origin + "/space/1" } : undefined,
      }}
      connectBridge={game.arena ? send => {
        arena.current ??= enterNightshift(route.invite);
        return arena.current.attach({ send, invite: setLobby, leave: () => friends.current?.leaveGame() });
      } : localMirror ? undefined : birdBridge(game.entry, kids, streamBirds)}
      pointerLock={game.arena}
    />}
    {phase !== "ready" && (!game?.entry.app || phase === "error") && <div className="published-status" role="status">
      <small>EKZA SPACE</small>
      <strong>{game?.entry.title ?? route.id}</strong>
      {phase === "error" ? <>
        <p>{tr("Игра недоступна или проверка сборки не пройдена.")}</p>
        <button onClick={() => { setGame(undefined); setPhase("opening"); retry(n => n + 1); }}>
          {tr("Повторить")}
        </button>
      </> : <p>{game ? tr("Подключаем игру…") : tr("Проверяем сборку игры…")}</p>}
    </div>}
    {phase === "ready" && game && !childPortal ? <>
      <button className="published-control" aria-label={tr("Меню игры")} title={tr("Меню игры")}
        aria-haspopup="dialog" onClick={() => info.current?.showModal()}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      <dialog className="published-info" ref={info} aria-label={tr("Меню игры")}
        onClick={e => { if (e.target === e.currentTarget) info.current?.close(); }}
        onClose={() => info.current?.parentElement?.querySelector("iframe")?.focus({ preventScroll: true })}>
        <article>
          <small>EKZA SPACE</small>
          <button type="button" className="published-dismiss" aria-label={tr("Close menu overlay")}
            onClick={() => info.current?.close()}>×</button>
          <h2>{game.entry.title}</h2>
          <p>{game.entry.source}</p>
          <code title={game.entry.releaseId}>{tr("Сборка игры")} · {game.entry.releaseId.slice(0, 12)}</code>
          {!localMirror && <a target="_blank" rel="noopener noreferrer"
            href={"https://github.com/" + game.entry.source + "/tree/" + new URL(game.entry.manifest).pathname.split("/")[3]}>
            {tr("Репозиторий игры")} ↗
          </a>}
          {game.arena && lobby && start && <button className="published-invite" type="button" aria-haspopup="dialog"
            onClick={() => {
              info.current?.close();
              start("squad", undefined, lobby);
            }}>
            <FriendsIcon/>{tr("Invite friends")}
          </button>}
          <button className="published-exit" onClick={exit}>{back}</button>
        </article>
      </dialog>
    </> : <button className="published-control published-exit" onClick={exit} aria-label={back} title={back}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" />
      </svg>
    </button>}
  </section>;
}
