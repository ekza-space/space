import { tr } from "../../i18n";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { readRecord, formatRecord } from "../arcade/records";
import type { CSSProperties } from "react";
import { catalog, ids, gameLink } from "../arcade/catalog";
import { GameIcon } from "../arcade/GameIcon";
import { arcadeGates, gamesByGate } from "./games";
import { routes, type Gate } from "./navigation";
import { PublishedShelf } from "../game-portals/PublishedShelf";
import "./shelf.css";

type ShelfProps = {
  birds: boolean;
  play: (id: Gate) => void;
  close: () => void;
  open: (hash: string) => void;
  nightshift: () => void;
};

export function GameShelf({ play, close, nightshift, open, birds }: ShelfProps) {
  if (birds) return (
    <section className="arc-list bird-library" aria-label={tr("Bird library")}>
      <div className="shelf-body">
        <header>
          <div><small>EKZA SPACE · BIRDVERSE</small><h1>{tr("Bird library")}</h1></div>
          <LanguagePicker />
          <button onClick={() => open("#games")}>← {tr("Games")}</button>
        </header>
        <PublishedShelf birds open={open} nightshift={nightshift} />
      </div>
    </section>
  );
  return (
    <section className="arc-list" aria-label={tr("Portal games")}>
      <div className="shelf-body">
        <header>
          <div>
            <small>EKZA SPACE</small>
            <h1>{tr("Portal games")}</h1>
          </div>
          <LanguagePicker />
          <button aria-label={tr("Close games")} onClick={close}>
            {tr("← Hall")}
          </button>
        </header>
        <PublishedShelf open={open} nightshift={nightshift} />
        <button className="shelf-night shelf-kids" onClick={() => play("Kids")} aria-label={routes.Kids.title}>
          <svg width="35" height="35" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 1.5l3.2 6.6 7.3 1-5.3 5.2 1.3 7.2-6.5-3.4-6.5 3.4 1.3-7.2-5.3-5.2 7.3-1z"/>
            <path d="M9.6 11.5v1m4.8-1v1m-4 2q1.6 1.8 3.2 0" fill="none" stroke="#483568" strokeWidth="1.25" strokeLinecap="round"/>
          </svg>
          <span><strong>{routes.Kids.title}</strong>{routes.Kids.detail}</span>
          <b aria-hidden="true">3D　↗</b>
        </button>
        <div className="shelf-academy">
          <button onClick={() => open("#academy")}><b>∫</b> {tr("Math studio")} <small>{tr("Simple Math")}</small></button>
          <button onClick={() => open("#piano")}><b>♫</b> {tr("Grand piano")} <small>{tr("Vibe Piano")}</small></button>
          <button onClick={() => open("#museum")}><b>♛</b> {tr("Музей шахмат")} <small>{tr("Совместный просмотр")}</small></button>
          <button onClick={() => open("#chess")}><b>♞</b> {tr("Chess Pocket")} <small>{tr("Club & puzzles")}</small></button>
        </div>
        <button className="shelf-night shelf-life" onClick={() => open("#life")} aria-label="Game of Life">
          <svg width="35" height="35" viewBox="0 0 23 23" fill="currentColor" aria-hidden="true">
            <path d="M8 0h7v7H8zm8 8h7v7h-7zM0 16h7v7H0zm8 0h7v7H8zm8 0h7v7h-7z"/>
          </svg>
          <span><strong>Game of Life</strong>{tr("Клеточный автомат Конвея")}</span>
          <b>64 × 48　↗</b>
        </button>
        <button className="shelf-night shelf-towers" onClick={() => open("#duel")} aria-label={tr("Play Tower Duel")}>
          <svg width="35" height="35" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
            <path d="M3 21h18M6 21l2-10-3-3V3h3v3h3V3h2v3h3V3h3v5l-3 3 2 10M8 11h8m-4 3v3"/>
          </svg>
          <span><strong>{tr("Башни 3D")}</strong> {tr("Parabola · Algebra duel")}</span>
          <b>1 × 1　↗</b>
        </button>
        <button className="shelf-night shelf-radar" onClick={() => open("#radar")} aria-label={tr("Play Parabola")}>
          <svg width="35" height="35" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
            <path d="M12 12 20 4M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M11 12a1 1 0 1 1 2 0 1 1 0 1 1-2 0"/>
          </svg>
          <span><strong>{tr("Parabola · Перехват")}</strong> {tr("Radar flights · Quadratic equations")}</span>
          <b>{tr("MATH ↗")}</b>
        </button>
        <button className="shelf-night shelf-omoba" onClick={() => play("Omoba")} aria-label={routes.Omoba.title}>
          <svg width="35" height="35" viewBox="0 0 24 24" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path stroke="currentColor" d="M4 15V4h11m5 5v11H9M7 17 17 7"/>
            <path fill="#79eaff" d="M1 19l4-4 4 4-4 4z"/>
            <path fill="#ff899c" d="M15 5l4-4 4 4-4 4z"/>
          </svg>
          <span><strong>{routes.Omoba.title}</strong>{routes.Omoba.detail}</span>
          <b>5 × 5　↗</b>
        </button>
        <div className="shelf-grid">
          {ids.map((id) => {
            const gate = arcadeGates.find((key) => gamesByGate[key] === id);
            const game = catalog[id];
            const { best } = readRecord(id);
            return (
              <button
                key={id}
                aria-label={tr("Play") + " " + game.name}
                onClick={() => gate ? play(gate) : open(gameLink(id))}
                style={{ "--accent": game.accent, "--tint": game.background } as CSSProperties}
              >
                <div className="shelf-badge">
                  <GameIcon game={game} size={34} />
                </div>
                <div>
                  <small>{gate ? routes[gate].title : tr("Games")}</small>
                  <strong>{game.name}</strong>
                </div>
                <span>
                  {best !== undefined ? <b>{tr("✦ Best")} {formatRecord(game, best)} · </b> : null}
                  {game.description}
                </span>
                <svg className="shelf-go" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M5 4L16 10 5 16Z" fill="currentColor" />
                </svg>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
