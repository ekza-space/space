import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { Academy } from "../session";
import { embedded } from "../embedded";
import { scanner } from "../radar/sound";
import { duel, views, myTurn, controlling, type Duel } from "./session";
import { puzzle, fmt, attackStep, defendStep, levels, type Levels } from "./rules";
import "./duel.css";

type State = ReturnType<Duel["snapshot"]>;
type Props = { s: State; game: Duel };
const names = ["Лазурь", "Янтарь"];
function LevelsBar({ game, s }: Props) {
  return (
    <div className="tw-levels" role="group" aria-label="Начать с уровня">
      {levels.map((name, i) => (
        <button key={i} aria-pressed={s.level === i + 1} onClick={() => game.level((i + 1) as Levels)}>
          <b>{i + 1}</b>
          {name}
        </button>
      ))}
    </div>
  );
}
function Welcome({ game, s }: Props) {
  const { roster } = useSyncExternalStore(game.session.subscribe, game.session.snapshot);
  return (
    <div className="tw-welcome">
      <div>
        <small>Парабола　/　Математическая дуэль</small>
        <h1>Битва башен</h1>
        <p>
          Попади в маяк соперника или защити свой встречной ракетой. За раунд — очко. После каждого раунда
          меняйтесь ролями.
        </p>
      </div>
      <div>
        <LevelsBar game={game} s={s} />
        <div className="tw-actions">
          <button className="tw-primary" onClick={() => game.local("bot")}>
            С ботом <span>↗</span>
          </button>
          <button onClick={() => game.local("pair")}>Вдвоём</button>
          {!embedded && roster && (
            <button className="tw-link" onClick={() => game.network()}>
              По сети
            </button>
          )}
        </div>
        <div className="tw-links">
          <button onClick={() => game.local("bot", 1)}>Начать с защиты</button>
          <button onClick={() => game.session.go("#radar")}>Тренажёр радара ↗</button>
        </div>
      </div>
    </div>
  );
}
function Lobby({ s, game }: Props) {
  const available = s.games.filter((g) => g.pilots.length === 1);
  const waiting = s.game.id > 0 && s.game.pilots.length === 1 && s.connected;
  return (
    <div className="tw-lobby">
      <div>
        <small>Арена　/　Один на один</small>
        <h2>{waiting ? "Ждём соперника · №" + s.game.id : "Сетевая дуэль"}</h2>
        {waiting ? (
          <p>Попроси друга открыть «Битву башен», выбрать «По сети» и зайти на арену №{s.game.id}.</p>
        ) : (
          <LevelsBar s={s} game={game} />
        )}
      </div>
      <div className="tw-list">
        {s.connected ? (
          !waiting && (
            <>
              <button className="tw-primary" disabled={s.busy} onClick={() => game.create()}>
                Открыть арену
              </button>
              {available.map((g) => (
                <button key={g.id} disabled={s.busy} onClick={() => game.join(g.id)}>
                  В бой · №{g.id} · {g.pilots[0].name} · {levels[Math.floor(g.turn / 2)]}
                </button>
              ))}
              {!available.length && <p>Открытых арен пока нет. Создай первую.</p>}
            </>
          )
        ) : s.error ? (
          <button onClick={() => game.network()}>Подключиться снова</button>
        ) : (
          <p>Связываемся с ареной…</p>
        )}
        <button onClick={game.home}>{waiting ? "Закрыть арену" : "К режимам"}</button>
      </div>
    </div>
  );
}
function Score({ s }: { s: State }) {
  const g = s.game;
  return (
    <div className="tw-score">
      {[0, 1].map((side) => (
        <div key={side} data-team={side}>
          <span>{g.pilots[side].name}</span>
          <b>{g.score[side] - Number(s.phase === "flight" && g.winner === side)}</b>
        </div>
      ))}
    </div>
  );
}
function Dial({
  name,
  kind,
  s,
  game,
  min,
  max,
}: Props & { name: string; kind: "b" | "t" | "z"; min: number; max: number }) {
  return (
    <div className="tw-dial">
      <button
        aria-label={"Уменьшить " + kind}
        disabled={s.busy || s[kind] <= min}
        onClick={() => game.adjust(kind, s[kind] - 1)}
      >
        −
      </button>
      <div>
        <small>{name}</small>
        <strong>
          {kind} = {fmt(s[kind])}
        </strong>
      </div>
      <button
        aria-label={"Увеличить " + kind}
        disabled={s.busy || s[kind] >= max}
        onClick={() => game.adjust(kind, s[kind] + 1)}
      >
        +
      </button>
    </div>
  );
}
function Controls({ game, s }: Props) {
  const { game: g, phase, route } = s;
  const q = puzzle(g, route);
  const active = controlling(s);
  const mine = myTurn(s);
  const attack = phase === "attack";
  const b0 = q.k * q.duration;
  const equation =
    (q.k ? (q.k === 1 ? "−" : "−" + q.k) + "t² + " : "") + (attack || q.k ? "b" : q.b) + "t + " + q.c;
  const target = attack ? q.end : q.gate;
  const goal = attack ? "h(" + q.duration + ") = " + target : "h(t) = " + target;
  const choices =
    q.level === 1
      ? ["Сигнал А", "Сигнал Б"]
      : q.level === 2
        ? ["Низкая дуга", "Высокая дуга"]
        : ["Вираж +", "Вираж −"];
  const depth = "z(t) = " + (q.curve < 0 ? "−" : "") + "t(6 − t)(t − 3) / 2";
  if (phase === "scan" || phase === "flight") {
    return (
      <div className="tw-scan">
        <small>{phase === "scan" ? "Радар · два замера" : "Наблюдение"}</small>
        <h2>{phase === "scan" ? "Первая ракета в воздухе" : g.block ? "Встречный пуск" : "Полёт к маяку"}</h2>
        <p>
          h(0) = {q.c}　·　h(1) = {q.h(1, g.shot!.b)}
        </p>
      </div>
    );
  }
  if (phase === "result") {
    const who = g.winner!;
    const hit = g.block && who !== g.turn % 2;
    const done = g.turn === 5;
    const outcome =
      g.score[0] === g.score[1] ? "Ничья" : "Победа · " + g.pilots[g.score[0] > g.score[1] ? 0 : 1].name;
    let detail = "";
    if (!g.block)
      detail = "Вместо h = " + q.end + " вышло " + q.h(q.duration, g.shot!.b) + ". " + attackStep(q);
    else {
      const { t, z } = g.block;
      detail =
        "При t = " +
        t +
        " высота " +
        q.h(t) +
        " " +
        (q.h(t) === q.gate ? "совпала с полем." : "вместо " + q.gate + ".");
      if (q.curve) detail += " Глубина ракеты " + fmt(q.z(t)) + ", прицела " + fmt(z) + ".";
      if (!hit)
        detail +=
          " Подходит " +
          q.future.map((v) => "t = " + v + (q.curve ? ", z = " + fmt(q.z(v)) : "")).join(" или ") +
          ".";
    }
    const ready = g.ready[s.me];
    return (
      <div className="tw-round">
        <div data-team={who}>
          <small>
            {g.pilots[who].name}　+1 · {hit ? "Перехват" : g.block ? "Маяк поражён" : "Атака мимо"}
          </small>
          <h2>{done ? outcome : hit ? "Башня спасена!" : g.block ? "Пробой щита!" : "Ракета прошла мимо"}</h2>
          <p>{detail}</p>
        </div>
        <div className="tw-actions">
          <button disabled={ready} onClick={() => game.replay()}>
            ↻ Повтор
          </button>
          {done ? (
            <button className="tw-primary" onClick={game.home}>
              К режимам
            </button>
          ) : (
            <button className="tw-primary" disabled={ready || s.busy} onClick={() => game.ready()}>
              {ready ? "Ждём соперника…" : "Сменить роли →"}
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="tw-round" data-team={active}>
      <div className="tw-question">
        <small>
          {names[active]}　/　{attack ? "Атака" : "Защита"}　·　{g.pilots[active].name}
        </small>
        <h2>{attack ? "Попади в маяк" : q.curve ? "Совмести такт и глубину" : "Перехвати ракету"}</h2>
        <p>
          {attack
            ? "Выбери маршрут и найди b, чтобы в такт " + q.duration + " попасть на высоту " + q.end + "."
            : "Радар · h(0) = " +
              q.c +
              " · h(1) = " +
              q.h(1) +
              " · " +
              (q.k ? "Найди b, t > 1" : "Ищи t > 1")}
        </p>
        <div className="tw-math">
          <b>{goal}</b>
          <span>h(t) = {equation}</span>
        </div>
        {!attack && !!q.curve && <div className="tw-depth">{depth}</div>}
      </div>
      {mine ? (
        <div className="tw-input">
          {attack && (
            <div className="tw-switch">
              {choices.map((choice, i) => (
                <button
                  key={choice}
                  disabled={s.busy}
                  onClick={() => game.select(i)}
                  aria-pressed={s.route === i}
                >
                  {choice}
                </button>
              ))}
            </div>
          )}
          <div className="tw-actions">
            {attack ? (
              <Dial name="Коэффициент" kind="b" min={b0 - 2} max={b0 + 3} game={game} s={s} />
            ) : (
              <>
                <Dial name="Такт" kind="t" min={2} max={q.duration - 1} game={game} s={s} />
                {!!q.curve && <Dial name="Глубина" kind="z" min={-5} max={5} game={game} s={s} />}
              </>
            )}
          </div>
          <div className="tw-actions">
            <button aria-pressed={s.hints} onClick={() => game.hint()}>
              Разбор
            </button>
            <button className="tw-primary" disabled={s.busy} onClick={() => game.launch()}>
              {attack ? "Пуск" : "Встречный пуск"} <span>↗</span>
            </button>
          </div>
          {s.hints && (
            <div role="status" className="tw-solve">
              {attack ? attackStep(q) : defendStep(q)}
              {!attack && !!q.curve && " Для t = " + s.t + " получаем z = " + fmt(q.z(s.t)) + "."}
            </div>
          )}
        </div>
      ) : (
        <div className="tw-scan">
          <h2>Ход соперника</h2>
          <p>{attack ? "Следи за запуском ракеты." : "Сейчас защищается другая башня."}</p>
        </div>
      )}
    </div>
  );
}

export default function BattleHud({
  session,
  enabled,
  leave,
}: {
  session: Academy;
  enabled: boolean;
  leave?: () => void;
}) {
  const game = duel(session);
  const s = useSyncExternalStore(game.subscribe, game.snapshot);
  const scene = useRef<HTMLDivElement>(null);
  const audio = useMemo(scanner, []);
  const sound = useRef(s.phase);
  const inGame = s.page === "battle";
  const cam = game.camera;
  const move = useRef({ x: 0, y: 0, a: 0, b: 0, id: -1 });
  useLayoutEffect(() => {
    views.set(game, scene.current!);
    return () => {
      views.delete(game);
      game.home();
      audio.close();
    };
  }, [game, audio]);
  useLayoutEffect(() => {
    game.enabled = enabled;
  }, [game, enabled]);
  useEffect(() => {
    if (s.phase !== sound.current && !s.muted) {
      if (s.phase === "scan" || s.phase === "flight") audio.ping("fly");
      if (s.phase === "defense") audio.ping("scan");
      if (s.phase === "result") audio.ping("hit");
    }
    sound.current = s.phase;
  }, [audio, s.phase, s.muted]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!enabled || e.altKey || e.ctrlKey || e.metaKey || !inGame || !myTurn(s)) return;
      if (e.key.startsWith("Arrow")) {
        const type = s.phase === "attack" ? "b" : e.key === "ArrowLeft" || e.key === "ArrowRight" ? "t" : "z";
        e.preventDefault();
        game.adjust(type, s[type] + (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enabled, s, game, inGame]);
  const view = (az: number, tilt: number, flat = false) => Object.assign(cam, { az, tilt, flat, zoom: 1 });
  return (
    <section className="tw-app" lang="ru" data-view={s.page} data-phase={s.phase}>
      <header>
        <button
          className="tw-back"
          aria-label={inGame ? "Покинуть бой" : "Выйти из арены"}
          onClick={inGame ? game.home : (leave ?? (() => session.go("#radar")))}
        >
          ←
        </button>
        <div className="tw-name">
          <small>EKZA SPACE</small>
          <strong>Битва башен</strong>
        </div>
        {inGame && <Score s={s} />}
        <div className="tw-right">
          {inGame ? (
            <div>
              <small>Раунд {s.game.turn + 1} / 6</small>
              <strong>{levels[Math.floor(s.game.turn / 2)]}</strong>
            </div>
          ) : (
            <button onClick={() => session.go("#academy")}>∫ Лекторий</button>
          )}
          <button
            className="tw-sound"
            aria-label={s.muted ? "Включить звук" : "Выключить звук"}
            onClick={() => game.mute()}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path
                d={
                  "M3 9h4l5-4v14l-5-4H3Z" + (s.muted ? "M16 9l6 6M22 9l-6 6" : "M16 9q3 3 0 6M19 5q6 7 0 14")
                }
              />
            </svg>
          </button>
        </div>
      </header>
      <div
        ref={scene}
        className="tw-space"
        onPointerDown={(e) => {
          if (!inGame || e.target !== e.currentTarget) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          move.current = { x: e.clientX, y: e.clientY, a: cam.az, b: cam.tilt, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const drag = move.current;
          if (drag.id === e.pointerId) {
            cam.flat = false;
            cam.az = drag.a + (drag.x - e.clientX) * 0.009;
            cam.tilt = Math.max(0.02, Math.min(1.55, drag.b + (e.clientY - drag.y) * 0.007));
          }
        }}
        onLostPointerCapture={() => {
          move.current.id = -1;
        }}
        onWheel={(e) => {
          if (inGame) cam.zoom = Math.min(1.85, Math.max(0.75, cam.zoom * Math.exp(-0.001 * e.deltaY)));
        }}
      >
        {inGame && (
          <div className="tw-camera">
            <button onClick={() => view(0, 0, true)}>Сбоку</button>
            <button onClick={() => view(-0.5, 0.51)}>3D</button>
            <button onClick={() => view(0, Math.PI / 2, true)}>Сверху</button>
          </div>
        )}
      </div>
      <div className="tw-dock">
        {s.error && <p role="alert">{s.error}</p>}
        {s.page === "home" ? (
          <Welcome game={game} s={s} />
        ) : s.page === "lobby" ? (
          <Lobby s={s} game={game} />
        ) : (
          <Controls game={game} s={s} />
        )}
      </div>
    </section>
  );
}
