import { useEffect, useRef, useState } from "react";
import { getSocketUrl } from "../../config/appConfig";
import { frameDocument } from "../../experiences/loader";
import { SandboxGame } from "../../experiences/sandbox";
import { language, tr } from "../../i18n";
import { LearningGame } from "./LearningGame";
import { maths } from "./learning";
import { arenaSession } from "./arena";
import { fetchGame } from "./registry";
import type { GameRoute } from "./route";
import { gameFetch, localMirror } from "./source";
import { priorCards, updateLetters } from "../kids/letters";
import "./published.css";

type Props = {
  route: GameRoute;
  // A curated child destination has a direct exit and no external links.
  childPortal?: { source?: string; back: string; learning?: boolean };
  nickname: string;
  report: (phase: "ready" | "loading") => void;
  leave: () => void;
};

function saveSlot(entry: { id: string; source: string; releaseId: string }) {
  const key = (id: string) => "ekza.portal.v1:" + id;
  const read = (id: string) => {
    try { return JSON.parse(localStorage.getItem(key(id)) || "null") as unknown; }
    catch { return null; }
  };
  const saved = read(entry.releaseId) ?? priorCards(entry, read);
  return { saved, save: (snapshot: unknown) => {
    localStorage.setItem(key(entry.releaseId), JSON.stringify(snapshot));
    updateLetters(entry, snapshot);
  }};
}

async function prepare(id: string, signal: AbortSignal, source?: string, learning?: boolean) {
  const { entry, bytes } = await fetchGame(id, signal, gameFetch);
  signal.throwIfAborted();
  if (source && source !== entry.source) throw new Error("Unexpected game publisher");
  if (learning && (!entry.app || (entry.id === maths.id && entry.source !== maths.source)))
    throw new Error("Missing Kids approval");
  const arena = import.meta.env.MODE !== "guest" && entry.id === "nightshift" && entry.source === "ekza-space/nightshift";
  return { ...frameDocument(bytes), entry, arena, slot: entry.app ? undefined : saveSlot(entry), course: entry.app ? { ...entry, app: entry.app } : undefined };
}

export default function PublishedGame({ route, nickname, report, leave, childPortal }: Props) {
  const info = useRef<HTMLDialogElement>(null);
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
    void prepare(route.id, signal, childPortal?.source, childPortal?.learning).then(result => {
      if (!signal.aborted) setGame(result);
    }).catch(() => {
      if (!signal.aborted) setPhase("error");
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [route.id, attempt, childPortal?.source, childPortal?.learning]);

  const back = childPortal?.back ?? (game?.arena || route.id === "nightshift" ? tr("Back to Portal Hall") : tr("К списку игр"));
  return <section className="published-game" data-phase={phase} aria-label={game?.entry.title || route.id}>
    {game?.course && phase !== "error" && <LearningGame html={game.html}
      entry={game.course} onExit={leave} onStatus={setPhase} />}
    {game?.slot && phase !== "error" && <SandboxGame
      html={game.html} {...game.slot} onExit={leave} onStatus={setPhase}
      context={{
        language,
        arena: game.arena ? { name: nickname, invite: route.invite ?? "", shareUrl: location.origin + "/space/1" } : undefined,
      }}
      connectBridge={game.arena ? send => arenaSession(getSocketUrl(), send) : undefined}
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
          <button className="published-exit" onClick={leave}>{back}</button>
        </article>
      </dialog>
    </> : <button className="published-control published-exit" onClick={leave} aria-label={back} title={back}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" />
      </svg>
    </button>}
  </section>;
}
