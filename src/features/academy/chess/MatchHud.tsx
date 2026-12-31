import { Clocks, BlitzChoice, VoiceBar } from "./TableTools";
import { tr } from "../../../i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Square } from "chess.js";
import { Icon } from "../Icon";
import { pieceName } from "./study";
import type { Match, Table } from "./match";
import { WalkControls } from "./WalkControls";
import "./match.css";

function players(table: Table) {
  return (
    (table.white?.name ?? tr("Белые")) +
    "  —  " +
    (table.black?.name ?? (table.result ? tr("Чёрные") : tr("Свободно")))
  );
}
function Lobby({ match, enabled }: { match: Match; enabled: boolean }) {
  const { tables, limit, status, error, busy, invitation } = match.snapshot();
  const [blitz, choose] = useState(false);
  const [list, show] = useState(false);
  const { chessName } = useSyncExternalStore(match.session.subscribe, match.session.snapshot);
  const Login = match.session.ChessLogin;
  const login = match.snapshot().login && !chessName;
  useEffect(() => {
    if (chessName) match.dismissLogin();
  }, [chessName, match]);
  const ready = status === "ready",
    waiting = tables.find((t) => !t.black && !t.result);
  const walking = match.walking;
  const nearby = walking ? match.floor.plan.desks.find((d) => d.slot === match.snapshot().nearby) : undefined;
  function hint() {
    if (error || !ready) return error || match.instruction;
    if (nearby?.table)
      return (
        tr("Стол №") +
        " " +
        nearby.table.id +
        (nearby.table.clock ? " · " + tr("Блиц") + " " + nearby.table.clock.mode : "")
      );
    if (walking && !nearby) return tr("Подойдите к столу или нажмите на него.");
    if (nearby || !tables.length) return tr("Откройте стол, чтобы сыграть белыми.");
    return tr("Выберите стол в зале или в списке.");
  }
  const count = tables.reduce((n, t) => n + Number(!!t.white) + Number(!!t.black), 0);
  return (
    <>
      {(blitz || invitation) && (
        <BlitzChoice
          match={match}
          slot={nearby?.table ? undefined : nearby?.slot}
          close={() => {
            match.cancelInvite();
            choose(false);
          }}
        />
      )}
      {walking && !list && !login && !invitation && !blitz && (
        <div className="ch-walk-tip ac-glass">
          <kbd>WASD</kbd> {tr("Движение")} <kbd>Shift</kbd> {tr("Бег")}
        </div>
      )}
      <div className="ac-float ac-glass">
        <button className="ch-museum" onClick={() => match.museum()}>
          {tr("Музей")}
        </button>
        <button onClick={match.toStudy}>
          <Icon id="back" />
          {tr("К задачам")}
        </button>
        <button onClick={match.local}>{tr("Вдвоём")}</button>
      </div>
      {walking && (
        <WalkControls
          match={match}
          enabled={enabled && !login && !list && !blitz && !invitation && ready && !busy}
        />
      )}
      {login && (
        <aside role="dialog" aria-label={tr("Вход в клуб")} className="ac-glass ac-pop ch-login">
          <header>
            <small>{tr("Шахматный клуб")}</small>
            <button onClick={match.dismissLogin} aria-label={tr("Закрыть")}>
              ×
            </button>
          </header>
          <h2>{tr("Вход в клуб")}</h2>
          <p>
            {tr(
              "Сетевые партии сохраняются в открытом архиве под именем Ekza. В музее можно смотреть без входа.",
            )}
          </p>
          {Login && <Login />}
        </aside>
      )}
      {!login && list && !invitation && (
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
                № {t.id}　{t.clock && tr("Блиц") + " " + t.clock.mode + " · "}
                {players(t)}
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
      <section
        className={"ac-panel ac-glass ch-duel ch-lobby" + (walking ? " ch-walking" : "")}
        aria-label={tr("Шахматный клуб")}
      >
        <div className="ch-duel-title">
          <div>
            <small>{ready ? tr("За столами ·") + " " + count : "EKZA SPACE"}</small>
            <strong>{nearby?.table ? players(nearby.table) : tr("Шахматный клуб")}</strong>
          </div>
          <div className="ch-hist">
            <button onClick={() => match.museum("archive")}>{tr("Архив")}</button>
            <button onClick={() => match.museum("top")}>{tr("Рейтинг")}</button>
          </div>
        </div>
        {ready && (
          <small className="ch-privacy">
            {chessName
              ? chessName + " · " + tr("Партии и рейтинг видны всем")
              : tr("Войдите для игры. Просмотр доступен всем.")}
          </small>
        )}
        <div className="ch-duel-bottom">
          <p role="status">{hint()}</p>
          {ready ? (
            <div>
              {tables.length < limit && (
                <button className="ch-blitz" disabled={busy} onClick={() => choose(true)}>
                  {tr("Блиц")}
                </button>
              )}
              {!!tables.length && (
                <button onClick={() => show(true)}>
                  {tr("Столы ·")} {tables.length}
                </button>
              )}
              {nearby ? (
                <button
                  className="ac-primary"
                  disabled={busy}
                  onClick={() => match.open(nearby.table?.id ?? 0, nearby.slot)}
                >
                  <kbd>E</kbd>
                  {!nearby.table
                    ? tr("Новый стол")
                    : nearby.table.black || nearby.table.result
                      ? tr("Смотреть")
                      : tr("Сесть")}
                </button>
              ) : waiting ? (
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
  const { view, table, side, promotion, result, busy, ply, selected, zoom, clock } = useSyncExternalStore(
    match.subscribe,
    match.snapshot,
  );
  const [blitz, choose] = useState(false);
  const [confirm, ask] = useState(false);
  useEffect(() => ask(false), [view, result]);
  useEffect(() => {
    if (!enabled || view === "lobby" || view === "watch" || confirm || blitz) return;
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
  }, [enabled, match, view, confirm, blitz]);
  if (view === "lobby") return <Lobby match={match} enabled={enabled} />;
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
      {blitz && local && <BlitzChoice match={match} local close={() => choose(false)} />}
      {live && table && match.voiceSocket && (
        <VoiceBar key={table.id} socket={match.voiceSocket} table={table.id} white={side === "w"} />
      )}
      <div className="ac-float ac-glass ch-table-tools">
        {local && !clock && !ply && <button onClick={() => choose(true)}>{tr("Блиц")}</button>}
        {!live && (
          <button onClick={match.leave} disabled={busy}>
            <Icon id="back" />
            {local ? tr("К задачам") : tr("В зал")}
          </button>
        )}
        <button aria-pressed={zoom} onClick={match.zoom}>
          {zoom ? tr("Общий план") : tr("Ближе")}
        </button>
        <button title={tr("Повернуть доску")} aria-label={tr("Повернуть доску")} onClick={match.flip}>
          <Icon id="flip" />
        </button>
      </div>
      <section aria-label={tr("Партия")} className="ac-panel ac-glass ch-duel">
        <div className="ch-duel-title">
          <div>
            <small>
              {clock && tr("Блиц") + " " + clock.mode + " · "}
              {local
                ? tr("На одном устройстве")
                : tr("Стол №") +
                  " " +
                  table?.id +
                  " · " +
                  (watch ? tr("Зритель") : side === "w" ? tr("Вы за белых") : tr("Вы за чёрных"))}
            </small>
            <strong>{table ? players(table) : tr("Белые — Чёрные")}</strong>
          </div>
          <b role="status">{match.instruction}</b>
        </div>
        <div className={"ch-duel-bottom" + (clock ? " ch-timed" : "")}>
          {clock && <Clocks clock={clock} ply={ply} />}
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
              {result && !!table?.game && table.ply > 0 ? (
                <button className="ch-last" onClick={() => match.museum("game-" + table.game)}>
                  {tr("Смотреть в музее")}{" "}
                  {table.delta != null &&
                    side &&
                    " · Elo " +
                      ((side === "w" ? 1 : -1) * table.delta >= 0 ? "+" : "") +
                      (side === "w" ? 1 : -1) * table.delta}
                </button>
              ) : (
                <p>
                  {table && !table.black && !result
                    ? tr("Другой игрок может сесть за этот стол в клубе.")
                    : selected
                      ? tr("Выбрано поле") + " " + selected
                      : ply
                        ? match.note
                        : watch
                          ? tr("Потяните, чтобы повернуть камеру")
                          : live
                            ? tr("Выход из зала завершит партию")
                            : tr("Выберите фигуру, затем поле")}
                </p>
              )}
              {local ? (
                <button disabled={!ply && !clock} onClick={() => (result ? reset() : ask(true))}>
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
