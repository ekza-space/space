import { tr } from "../../../i18n";
import { embedded } from "../embedded";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Square } from "chess.js";
import type { Academy } from "../session";
import { Icon } from "../Icon";
import { moveText, pieceName, study, type Study } from "./study";
import { moments } from "./stories";
import { match } from "./match";
import { MatchHud } from "./MatchHud";
import "./chess.css";

declare const __EKZA_OFFLINE__: boolean;
function Collection({ chess, close }: { chess: Study; close: () => void }) {
  const { passed, index } = useSyncExternalStore(chess.subscribe, chess.snapshot);
  const [archive, tab] = useState(index < 0);
  const [library, setLibrary] = useState(chess.library);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [text, update] = useState(""),
    [query, search] = useState(""),
    [offset, page] = useState(0);
  const chooseFile = useRef<HTMLInputElement>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const results = useMemo(() => library?.search(query, offset) ?? [], [library, query, offset]);
  useEffect(() => {
    const t = setTimeout(() => {
      page(0);
      search(text);
    }, 260);
    return () => clearTimeout(t);
  }, [text]);
  const load = async (file?: File) => {
    const getLibrary =
      typeof __EKZA_OFFLINE__ !== "undefined" && __EKZA_OFFLINE__ ? null : () => import("./library");
    if (!getLibrary) return;
    wait(true);
    fail("");
    try {
      const lib = await (await getLibrary()).loadLibrary(file);
      if (!live.current) {
        lib.close();
        return;
      }
      chess.library?.close();
      chess.library = lib;
      setLibrary(lib);
    } catch (e) {
      fail(
        e instanceof Error && e.message === "version"
          ? tr("Подойдёт архив Chess Pocket из 79 921 партии. Версия файла отличается.")
          : tr("Архив не загрузился. Откройте файл Chess Pocket с устройства или проверьте соединение и HTTPS."),
      );
    } finally {
      wait(false);
    }
  };
  return (
    <aside className="ac-pop ac-glass ch-collection" role="dialog" aria-label={tr("Партии Chess Pocket")}>
      <header>
        <small>
          Chess Pocket · {passed.length} {tr("из")} {moments.length} {tr("решено")}
        </small>
        <button onClick={close} aria-label={tr("Закрыть")}>
          <Icon id="close" />
        </button>
      </header>
      {!embedded && (
        <div className="ch-tabs">
          <button aria-pressed={!archive} onClick={() => tab(false)}>
            {tr("Комбинации")}
          </button>
          <button aria-pressed={archive} onClick={() => tab(true)}>
            {tr("Весь архив")}
          </button>
        </div>
      )}
      {!archive ? (
        <>
          <h2>{tr("Найди ход мастера")}</h2>
          <p>{tr("Сделайте два хода за одного из игроков. Соперник ответит так, как в партии.")}</p>
          {moments.map((entry, i) => (
            <button
              className="ac-row"
              key={entry.game.id}
              aria-pressed={index === i}
              onClick={() => {
                chess.choose(i);
                close();
              }}
            >
              <span>
                <b>{entry.theme}</b>
                <span>{entry.meet}</span>
              </span>
              <Icon id={passed.includes(i) ? "check" : "next"} />
            </button>
          ))}
        </>
      ) : !library ? (
        <>
          <h2>{tr("79 921 партия")}</h2>
          <p>
            {tr("Выберите игру из картотеки Chess Pocket за 1848–2026 годы. Остановите просмотр на любом ходу и попробуйте угадать следующий.")}
          </p>
          <button className="ac-primary" disabled={busy} onClick={() => void load()}>
            {busy ? tr("Загрузка…") : tr("Загрузить с GitHub · 13 МБ")}
          </button>
          <button className="ac-row" disabled={busy} onClick={() => chooseFile.current?.click()}>
            {tr("Открыть файл SQLite или GZ")}
            <Icon id="book" />
          </button>
          <input
            type="file"
            hidden
            ref={chooseFile}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void load(file);
              event.target.value = "";
            }}
          />
          <p>
            {tr("Подойдёт выгрузка SQLite из Chess Pocket или файл data/archive.sqlite.gz из репозитория. Данные откроются на этом устройстве.")}
          </p>
        </>
      ) : (
        <>
          <input
            type="search"
            autoFocus
            aria-label={tr("Поиск по архиву")}
            placeholder={tr("Фамилия латиницей, турнир, год или ID")}
            value={text}
            onChange={(e) => update(e.target.value)}
          />
          <div className="ch-results" key={offset + ":" + query}>
            {results.slice(0, 20).map((row) => (
              <button
                key={row.id}
                className="ac-row"
                onClick={() => {
                  try {
                    chess.open(library.game(row.id));
                    close();
                  } catch {
                    fail(tr("Не удалось прочитать запись этой партии."));
                  }
                }}
              >
                <span>
                  <b>
                    {row.w} — {row.b}
                  </b>
                  <span>
                    {row.day} · {row.event} · № {row.id}
                  </span>
                </span>
                <Icon id="next" />
              </button>
            ))}
            {!results.length && <p>{tr("По этому запросу партий нет.")}</p>}
          </div>
          <header>
            <button disabled={!offset} onClick={() => page(offset - 20)}>
              <Icon id="prev" />
              {tr("Назад")}
            </button>
            {1 + offset / 20}
            <button disabled={results.length < 21} onClick={() => page(offset + 20)}>
              {tr("Далее")}
              <Icon id="next" />
            </button>
          </header>
        </>
      )}
      {error && (
        <p role="status" className="ac-warn">
          {error}
        </p>
      )}
    </aside>
  );
}

export default function ChessHud({ session, enabled }: { session: Academy; enabled: boolean }) {
  const duel = match(session);
  const { view } = useSyncExternalStore(duel.subscribe, duel.snapshot);
  return view === "study" ? (
    <StudyHud session={session} enabled={enabled} />
  ) : (
    <MatchHud match={duel} enabled={enabled} />
  );
}
function StudyHud({ session, enabled }: { session: Academy; enabled: boolean }) {
  const chess = study(session);
  const value = useSyncExternalStore(chess.subscribe, chess.snapshot);
  const { mode, ply, hint, selected, promotion, index, playing, blind } = value;
  const [panel, show] = useState(false);
  const replay = mode === "replay",
    solving = mode === "guess" || mode === "found";
  const complete = mode === "solved";
  const scene = chess.story;
  const title = chess.game.w + " — " + chess.game.b;
  const { xr } = useSyncExternalStore(session.subscribe, session.snapshot);
  useEffect(() => {
    if (!enabled || xr) return;
    let file = "";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show(false);
        return;
      }
      if (panel || e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target instanceof HTMLInputElement)
        return;
      if (replay) {
        if (e.key === "ArrowLeft") chess.seek(chess.snapshot().ply - 1);
        if (e.key === "ArrowRight") chess.seek(chess.snapshot().ply + 1);
      } else {
        if (/^Key[A-H]$/.test(e.code)) file = e.code.slice(-1).toLowerCase();
        if (file && /^[1-8]$/.test(e.key)) {
          chess.pick((file + e.key) as Square);
          file = "";
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chess, panel, xr, enabled, replay]);
  const name = replay || solving ? title : scene.theme;
  const message = chess.instruction;
  const subhead =
    replay || solving
      ? chess.game.day + " · № " + chess.game.id
      : "0" + (index + 1) + " / " + String(moments.length).padStart(2, "0") + "　" + scene.meet;
  return (
    <>
      <div className="ac-float ac-glass">
        <button onClick={() => session.go("#museum")}>{tr("Музей")}</button>
        {session.connectClub && session.ChessLogin && (
          <button className="ch-club" onClick={match(session).toClub}>
            {tr("Клуб")}
          </button>
        )}
        <button onClick={match(session).local} title={tr("Два игрока на одном устройстве")}>
          {tr("Вдвоём")}
        </button>
        <button
          aria-label={tr("Партии")}
          onClick={() => {
            chess.pause();
            show(!panel);
          }}
          aria-pressed={panel}
        >
          <Icon id="book" />
          <span>{tr("Партии")}</span>
        </button>
        <button aria-label={tr("Повернуть доску")} title={tr("Повернуть доску")} onClick={chess.flip}>
          <Icon id="flip" />
        </button>
      </div>
      {panel && <Collection chess={chess} close={() => show(false)} />}
      <section
        className={"ac-glass ac-panel ch-panel" + (replay ? " ch-replay" : "")}
        aria-label={tr("Chess Pocket")}
      >
        <div className="ch-story">
          <button
            className="ac-title"
            aria-label={tr("Выбрать комбинацию")}
            onClick={() => {
              chess.pause();
              show(true);
            }}
          >
            <small>{subhead}</small>
            <strong>
              {name}
              <Icon id="down" />
            </strong>
          </button>
          <div aria-live="polite">
            <b className={complete || mode === "found" ? "ac-ok" : ""}>
              {complete
                ? (tr("Мат ·") + " ") + moveText(chess.position.move)
                : mode === "reply"
                  ? tr("Ответ соперника")
                  : replay
                    ? tr("Ход партии")
                    : mode === "found"
                      ? tr("Ход найден")
                      : tr("{0}. Ход {1}", Math.floor(ply / 2) + 1, chess.turn)}
            </b>
            <p className={value.feedback ? "ac-warn" : ""}>{message}</p>
          </div>
        </div>
        <div className="ac-tools">
          {promotion ? (
            (["q", "r", "b", "n"] as const).map((type) => (
              <button key={type} onClick={() => chess.pick(promotion, type)}>
                {pieceName[type]}
              </button>
            ))
          ) : replay ? (
            <>
              <button onClick={() => chess.seek(0)} aria-label={tr("К началу партии")}>
                <Icon id="again" />
              </button>
              <button onClick={() => chess.seek(ply - 1)} aria-label={tr("Предыдущий ход")} disabled={ply === 0}>
                <Icon id="prev" />
              </button>
              <button onClick={chess.autoplay} aria-label={playing ? tr("Остановить показ") : tr("Автопоказ")}>
                <Icon id={playing ? "pause" : "play"} />
              </button>
              <button
                onClick={() => chess.seek(ply + 1)}
                aria-label={tr("Следующий ход")}
                disabled={ply === chess.end}
              >
                <Icon id="next" />
              </button>
              <input
                aria-label={tr("Позиция в партии")}
                type="range"
                min={0}
                max={chess.end}
                value={ply}
                onChange={(e) => chess.seek(+e.target.value)}
              />
              <button aria-pressed={blind} onClick={chess.see}>
                {blind ? tr("К доске") : tr("Вслепую")}
              </button>
              <button onClick={chess.guess} className="ac-primary" disabled={ply === chess.end}>
                {tr("Угадать ход")}
              </button>
              {index >= 0 && <button onClick={() => chess.choose(index)}>{tr("К задаче")}</button>}
            </>
          ) : (
            <>
              <button onClick={() => chess.seek(solving ? ply : 0)}>
                <Icon id={solving ? "prev" : "play"} />
                {solving ? tr("К партии") : tr("Вся партия")}
              </button>
              {complete && (
                <button onClick={() => chess.choose(index)} aria-label={tr("Повторить")}>
                  <Icon id="again" />
                </button>
              )}
              <span className="ch-between">
                {solving ? (
                  tr("Chess Pocket")
                ) : !value.passed.length && mode === "puzzle" && ply === chess.end - 3 && !selected ? (
                  <span className="ch-learn">{tr("Выберите фигуру, затем поле")}</span>
                ) : (
                  <>
                    <i className={ply >= chess.end - 2 ? "played" : ""} />
                    <i className={complete ? "played" : ""} />
                  </>
                )}
                {selected && " " + selected}
              </span>
              {complete ? (
                <button className="ac-primary" onClick={chess.another}>
                  {tr("Дальше")}
                  <Icon id="next" />
                </button>
              ) : mode === "found" ? (
                <button className="ac-primary" onClick={chess.guess} disabled={!chess.next}>
                  {tr("Ещё ход")}
                  <Icon id="next" />
                </button>
              ) : (
                <button className="ac-primary" onClick={chess.clue} disabled={mode === "reply"}>
                  <Icon id="bulb" />
                  {hint === 2 ? tr("Скрыть") : hint ? tr("Показать ход") : tr("Подсказка")}
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
