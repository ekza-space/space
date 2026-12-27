import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { tr } from "../../../i18n";
import { clockText, remaining, type Clock, type Blitz } from "./clock";
import { TableVoice } from "./voice";
import type { Socket } from "socket.io-client";
import type { Match } from "./match";

export function Clocks({ clock, ply }: { clock: Clock; ply: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (clock.start == null) return;
    const timer = setInterval(() => tick((x) => x + 1), 100);
    return () => clearInterval(timer);
  }, [clock.start]);
  const times = remaining(clock, ply, performance.now());
  return (
    <div className="ch-clocks" role="timer">
      {times.map((ms, i) => (
        <span key={i} data-active={clock.start != null && ply % 2 === i} data-low={ms < 10000}>
          <i aria-label={i ? tr("Чёрные") : tr("Белые")}>{i ? "♚" : "♔"}</i>
          {clockText(ms)}
        </span>
      ))}
    </div>
  );
}

export function BlitzChoice({
  match,
  close,
  local = false,
  slot,
}: {
  match: Match;
  close: () => void;
  local?: boolean;
  slot?: number;
}) {
  const { invitation } = match.snapshot();
  const choose = (mode: Blitz) => {
    if (invitation) match.accept();
    else if (local) match.startClock(mode);
    else match.open(0, slot, mode);
    close();
  };
  return (
    <aside className="ac-glass ac-pop ch-options" role="dialog" aria-label={tr("Блиц")}>
      <header>
        <small>
          {tr("Блиц")} {invitation && " · № " + invitation.table}
        </small>
        <button onClick={close} aria-label={tr("Закрыть")}>
          ×
        </button>
      </header>
      <p>
        {local
          ? tr("Запустить часы для обоих игроков?")
          : tr("Часы белых пойдут, когда второй игрок сядет за стол.")}
      </p>
      {(["3+2", "5+0"] as const)
        .filter((mode) => !invitation || invitation.mode === mode)
        .map((mode) => (
          <button className="ac-row" key={mode} onClick={() => choose(mode)}>
            <b>{mode}</b>
            <span>{mode === "3+2" ? tr("3 мин + 2 с за ход") : tr("5 мин без добавления")}</span>
          </button>
        ))}
      <button onClick={close}>{tr("Отмена")}</button>
    </aside>
  );
}

export function VoiceBar({ socket, table, white }: { socket: Socket; table: number; white: boolean }) {
  const call = useMemo(() => new TableVoice(socket, table, white), [socket, table, white]);
  const { phase, muted, blocked } = useSyncExternalStore(call.subscribe, call.snapshot);
  const [dialog, show] = useState(false);
  useEffect(call.attach, [call]);
  const invited = phase === "invited";
  const label =
    phase === "waiting"
      ? tr("Ждём ответа…")
      : phase === "connecting"
        ? tr("Соединение…")
        : phase === "denied"
          ? tr("Нет доступа к микрофону")
          : phase === "failed"
            ? tr("Связь не установлена")
            : tr("Голос");
  const cancel = () => {
    show(false);
    if (invited) call.leave();
  };
  return (
    <>
      <div className="ch-voice ac-glass">
        {phase === "live" ? (
          <>
            {blocked && <button onClick={call.listen}>{tr("Включить звук")}</button>}
            <button aria-pressed={muted} onClick={call.mute}>
              {muted ? tr("Включить микрофон") : tr("Выключить микрофон")}
            </button>
            <button onClick={call.leave}>{tr("Завершить звонок")}</button>
          </>
        ) : phase === "waiting" || phase === "connecting" ? (
          <>
            <span>{label}</span>
            <button onClick={call.leave}>{tr("Отмена")}</button>
          </>
        ) : (
          <button className={invited ? "ac-primary" : ""} onClick={() => show(true)}>
            {invited ? tr("Входящий звонок") : label}
          </button>
        )}
        {invited && !dialog && <button onClick={call.leave}>{tr("Отклонить")}</button>}
      </div>
      {dialog && (
        <aside className="ac-glass ac-pop ch-options" role="dialog" aria-label={tr("Голос")}>
          <header>
            <small>{tr("Голос · только вдвоём")}</small>
            <button onClick={cancel} aria-label={tr("Закрыть")}>
              ×
            </button>
          </header>
          <p>
            {tr(
              "Микрофон включится только с согласия обоих. При прямом соединении WebRTC соперник может узнать ваш IP-адрес. Для связи используется Google STUN.",
            )}
          </p>
          <button
            className="ac-primary"
            onClick={() => {
              show(false);
              call.join();
            }}
          >
            {invited ? tr("Принять звонок") : tr("Позвать соперника")}
          </button>
          <button onClick={cancel}>{invited ? tr("Отклонить") : tr("Отмена")}</button>
        </aside>
      )}
    </>
  );
}
