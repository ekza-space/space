import { tr } from "../../../i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Square } from "chess.js";
import { Icon } from "../Icon";
import { pieceName } from "./study";
import type { Match, Table } from "./match";
import "./match.css";

function players(table: Table) {
  return (
    (table.white?.name ?? tr("Белые")) + "  —  " + (table.black?.name ?? (table.result ? tr("Чёрные") : tr("Свободно")))
  );
}
function Lobby({ match }: { match: Match }) {
  const { tables, limit, status, error, busy } = match.snapshot();
  const [list, show] = useState(false);
  const ready = status === "ready",
    waiting = tables.find((t) => !t.black && !t.result);
  const count = tables.reduce((n, t) => n + Number(!!t.white) + Number(!!t.black), 0);
  return (
    <>
      <div className="ac-float ac-glass">
        <button onClick={match.toStudy}>
          <Icon id="back" />{tr("К задачам")}
        </button>
        <button onClick={match.local}>{tr("Вдвоём")}</button>
      </div>
      {list && (
        <aside role="dialog" aria-label={tr("Столы клуба")} className="ac-glass ac-pop ch-desk-list">
          <header>
            <small>
              {tr("Шахматный клуб ·")} {tables.length} / {limit}
            </small>
            <button aria-label={tr("Закрыть")} onClick={() => show(false)}>
              <Icon id="close" />
            </button>
          </header>
          {tables.map((t) => (
            <button key={t.id} disabled={busy} onClick={() => match.open(t.id)} className="ac-row">
              <span>
                № {t.id}　{players(t)}
              </span>
              <b>{t.black || t.result ? tr("Смотреть") : tr("Сесть")}</b>
            </button>
          ))}
          {tables.length < limit && (
            <button className="ac-row" onClick={() => match.open(0)} disabled={busy}>
              {tr("+ Новый стол")}
            </button>
          )}
        </aside>
      )}
      <section className="ac-panel ac-glass ch-duel ch-lobby" aria-label={tr("Шахматный клуб")}>
        <div className="ch-duel-title">
          <div>
            <small>{ready ? (tr("За столами ·") + " ") + count : "EKZA SPACE"}</small>
            <strong>{tr("Шахматный клуб")}</strong>
          </div>
          {ready && (
            <input
              maxLength={18}
              aria-label={tr("Имя в клубе")}
              defaultValue={match.name}
              onChange={(e) => (match.name = e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder={tr("Ваше имя")}
            />
          )}
        </div>
        <div className="ch-duel-bottom">
          <p role="status">
            {error ||
              (ready
                ? !tables.length
                  ? tr("Откройте стол, чтобы сыграть белыми.")
                  : tr("Выберите стол в зале или в списке.")
                : match.instruction)}
          </p>
          {ready ? (
            <div>
              {!!tables.length && <button onClick={() => show(true)}>{tr("Столы ·")} {tables.length}</button>}
              {waiting ? (
                <button className="ac-primary" disabled={busy} onClick={() => match.open(waiting.id)}>
                  {tr("Сесть за №")} {waiting.id}
                </button>
              ) : (
                tables.length < limit && (
                  <button className="ac-primary" disabled={busy} onClick={() => match.open(0)}>
                    {tr("Новый стол")}
                  </button>
                )
              )}
            </div>
          ) : (
            status === "offline" && (
              <button className="ac-primary" onClick={match.enter}>
                {tr("Повторить")}
              </button>
            )
          )}
        </div>
      </section>
    </>
  );
}

export function MatchHud({ match, enabled }: { match: Match; enabled: boolean }) {
  const { view, table, side, promotion, result, busy, ply, selected } = useSyncExternalStore(
    match.subscribe,
    match.snapshot,
  );
  const [confirm, ask] = useState(false);
  useEffect(() => ask(false), [view, result]);
  useEffect(() => {
    if (!enabled || view === "lobby" || view === "watch" || confirm) return;
    let file = "";
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
      if (/^Key[A-H]$/.test(e.code)) file = e.code.slice(-1).toLowerCase();
      if (file && /^[1-8]$/.test(e.key)) {
        match.pick((file + e.key) as Square);
        file = "";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, match, view, confirm]);
  if (view === "lobby") return <Lobby match={match} />;
  const local = view === "local",
    watch = view === "watch",
    live = !result && !local && !watch && !!table?.black;
  const reset = () => {
    ask(false);
    if (local) match.local();
    else match.resign();
  };
  return (
    <>
      <div className="ac-float ac-glass">
        {!live && (
          <button onClick={match.leave} disabled={busy}>
            <Icon id="back" />
            {local ? tr("К задачам") : tr("В зал")}
          </button>
        )}
        <button title={tr("Повернуть доску")} aria-label={tr("Повернуть доску")} onClick={match.flip}>
          <Icon id="flip" />
        </button>
      </div>
      <section aria-label={tr("Партия")} className="ac-panel ac-glass ch-duel">
        <div className="ch-duel-title">
          <div>
            <small>
              {local
                ? tr("На одном устройстве")
                : (tr("Стол №") + " ") +
                  table?.id +
                  " · " +
                  (watch ? tr("Зритель") : side === "w" ? tr("Вы за белых") : tr("Вы за чёрных"))}
            </small>
            <strong>{table ? players(table) : tr("Белые — Чёрные")}</strong>
          </div>
          <b role="status">{match.instruction}</b>
        </div>
        <div className="ch-duel-bottom">
          {confirm ? (
            <>
              <p>{local ? tr("Начать партию заново?") : tr("Сдаться и завершить партию?")}</p>
              <div>
                <button onClick={() => ask(false)}>{tr("Отмена")}</button>
                <button className="ac-primary" disabled={busy} onClick={reset}>
                  {tr("Да")}
                </button>
              </div>
            </>
          ) : promotion ? (
            <div>
              {(["q", "r", "b", "n"] as const).map((type) => (
                <button key={type} onClick={() => match.pick(promotion, type)}>
                  {pieceName[type]}
                </button>
              ))}
            </div>
          ) : (
            <>
              <p>
                {table && !table.black && !result
                  ? tr("Другой игрок может сесть за этот стол в клубе.")
                  : selected
                    ? (tr("Выбрано поле") + " ") + selected
                    : ply
                      ? match.note
                      : live
                        ? tr("Выход из зала завершит партию")
                        : tr("Выберите фигуру, затем поле")}
              </p>
              {local ? (
                <button disabled={!ply} onClick={() => (result ? reset() : ask(true))}>
                  <Icon id="again" />
                  {tr("Новая партия")}
                </button>
              ) : live ? (
                <button disabled={busy} onClick={() => ask(true)}>
                  {tr("Сдаться")}
                </button>
              ) : (
                <button className="ac-primary" onClick={match.leave} disabled={busy}>
                  {watch || result ? tr("К столам") : tr("Встать")}
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
