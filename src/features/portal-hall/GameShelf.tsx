import { readRecord, formatRecord } from "../arcade/records";
import type { CSSProperties } from "react";
import { catalog } from "../arcade/catalog";
import { GameIcon } from "../arcade/GameIcon";
import { gamesByGate } from "./games";
import { gates, routes, type Gate } from "./navigation";
import kitten from "./nightshift-kitten.webp";
import "./shelf.css";

type ShelfProps = {
  play: (id: Gate) => void;
  close: () => void;
  nightshift: () => void;
};

export function GameShelf({ play, close, nightshift }: ShelfProps) {
  return (
    <section className="arc-list" aria-label="Portal games">
      <div className="shelf-body">
        <header>
          <div>
            <small>EKZA SPACE</small>
            <h1>Portal games</h1>
          </div>
          <button aria-label="Close games" onClick={close}>
            ← Hall
          </button>
        </header>
        <button className="shelf-night" onClick={nightshift} aria-label="Play Nightshift">
          <img src={kitten} alt="" width="80" height="80" />
          <span><strong>Nightshift</strong> Tactical FPS · Solo vs bots</span>
          <b>PIER 09　↗</b>
        </button>
        <div className="shelf-grid">
          {gates.map((gate) => {
            const game = catalog[gamesByGate[gate]];
            const { best } = readRecord(gamesByGate[gate]);
            return (
              <button
                key={gate}
                aria-label={"Play " + game.name}
                onClick={() => play(gate)}
                style={{ "--accent": game.accent, "--tint": game.background } as CSSProperties}
              >
                <div className="shelf-badge">
                  <GameIcon game={game} size={34} />
                </div>
                <div>
                  <small>{routes[gate].title}</small>
                  <strong>{game.name}</strong>
                </div>
                <span>
                  {best !== undefined ? <b>✦ Best {formatRecord(game, best)} · </b> : null}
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
