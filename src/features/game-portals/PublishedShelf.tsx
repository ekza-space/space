import { useEffect, useState } from "react";
import { tr } from "../../i18n";
import { doorFor } from "../kids/courses";
import { title as lessonTitle, hint } from "../kids/labels";
import { listGames } from "./registry";
import { gameFetch, localMirror } from "./source";
import "./published.css";
import { isBirdVerse } from "./birdJournal";
import { BirdExpedition } from "./BirdExpedition";

export function PublishedShelf({ open, nightshift, birds = false }: { birds?: boolean; open: (hash: string) => void; nightshift: () => void }) {
  const [items, setItems] = useState<Awaited<ReturnType<typeof listGames>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      current?.abort();
      const controller = current = new AbortController();
      const timeout = window.setTimeout(() => {
        if (current === controller) { controller.abort(); setFailed(true); }
      }, 12000);
      try {
        const games = await listGames(controller.signal, gameFetch);
        if (!controller.signal.aborted) { setFailed(false); setItems(games); }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 90_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attempt]);

  const expedition = items?.find(isBirdVerse);
  const unavailable = failed ? <button className="published-retry" onClick={() => { setFailed(false); retry(n => n + 1); }}>
    {tr("Каталог недоступен. Повторить")} ↻
  </button> : !items ? <p role="status">{tr("Загружаем игры…")}</p> : null;
  if (birds) return unavailable ?? (expedition
    ? <BirdExpedition entry={expedition} library open={open} />
    : <p>{tr("The BirdVerse expedition is currently unavailable.")}</p>);

  return <section className="published-shelf" aria-label={tr("Игры сообщества")}>
    <div className="published-heading">
      <h2>{tr("Игры сообщества")}</h2>
      {import.meta.env.MODE !== "guest" && <a href={localMirror ? "/games/submission.txt" : "https://github.com/ekza-space/space-games#submit-a-game"}
        target="_blank" rel="noopener noreferrer">{tr("Предложить игру")} ↗</a>}
    </div>
    {unavailable ?? (!items?.length ? <p>{tr("Здесь появятся игры после проверки.")}</p> :
      <div className="published-grid">
        {expedition && <BirdExpedition entry={expedition} open={open} />}
        {items.map(game => {
          if (game === expedition) return null;
          const pier = game.id === "nightshift";
          const door = doorFor(game.id);
          const title = door ? lessonTitle[door] : game.title;
          const detail = door === "letters" ? tr("Русский А–Я · Английский A–Z") : door ? hint[door] : game.id;
          return <button key={game.releaseId} data-pier={pier} title={door ? game.title : undefined}
            aria-label={pier ? tr("Play Nightshift") : tr("Play") + " " + title}
            aria-description={door ? detail : undefined}
            onClick={() => pier ? nightshift() : open("#game/" + game.id)}>
            <span>
              <small>{pier ? "PIER 09" : game.source.split("/")[0]}</small>
              <strong>{title}</strong>
              <em>{pier ? tr("Tactical FPS · Solo / 2v2") : detail}</em>
            </span>
            <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="15" fill="currentColor" />
              <path d="M13 10l9 6-9 6z" fill="#081725" />
            </svg>
          </button>;
        })}</div>)}
  </section>;
}
