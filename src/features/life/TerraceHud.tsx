import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import MobileControls from "../../components/MobileControls";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { tr } from "../../i18n";
import type { GamePresence } from "../scenes/useSpaceGame";
import { seeds, type Terrace } from "./shared";
import { IconButton, labels, Stamp } from "./Hud";
import { useFriends } from "../friends/Friends";
import "./terrace.css";

function Invite() {
  const { session, start } = useFriends();
  const [result, set] = useState<"copied" | "manual">();
  const label = result === "copied" ? tr("Ссылка скопирована") : session ? tr("Copy link") : tr("Пригласить друга");
  const url = location.origin + "/space/1#life";
  useEffect(() => {
    if (!result) return;
    const timeout = setTimeout(() => set(undefined), result === "manual" ? 12000 : 2200);
    return () => clearTimeout(timeout);
  }, [result]);
  return (
    <div className="lt-invite">
      {session && <button onClick={() => start?.("squad")}>{tr("Friends")}</button>}
      <button className="lt-copy" aria-label={label} title={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set("copied");
          } catch {
            set("manual");
          }
        }}
      >
        <span>{label}</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {result === "copied" ? <path d="M4 13l5 5L20 6"/> :
            <path d="M10 14l4-4M7 11 5 13a4.25 4.25 0 006 6l3-3M17 13l2-2a4.25 4.25 0 00-6-6l-3 3"/>}
        </svg>
      </button>
      {result === "manual" && (
        <input readOnly aria-label={tr("Copy link")} value={url} onFocus={(e) => e.currentTarget.select()} />
      )}
    </div>
  );
}

function Help({ life }: { life: Terrace }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={() => life.guide(false)}
      aria-label={tr("Общее поле")}
      onClick={(e) => {
        if (e.target === dialog.current) life.guide(false);
      }}
    >
      <article>
        <header>
          <h2>{tr("Общее поле")}</h2>
          <IconButton id="close" title={tr("Close")} run={() => life.guide(false)} />
        </header>
        <p>
          {tr(
            "Здесь одна колония на всех. Ходите по светящимся клеткам, выбирайте фигуру и нажимайте на поле. Кнопка «Добавить» ставит фигуру в золотой круг перед вами.",
          )}
        </p>
        <p>
          {tr(
            "WASD — движение, Shift — бег, пробел — прыжок. E — добавить фигуру, R — повернуть. Потяните за экран, чтобы осмотреться, или отдалите камеру колесом или щипком.",
          )}
        </p>
        <p>
          {tr(
            "У каждой клетки восемь соседей. Пустая оживает при трёх живых соседях. Живая выживает при двух или трёх. Остальные погибают. Все клетки обновляются одновременно.",
          )}
        </p>
        <p>
          {tr(
            "Пока вы здесь, поле развивается четыре раза в секунду. Для паузы, рисования и опытов на чистом поле откройте одиночный режим.",
          )}
        </p>
      </article>
    </dialog>
  );
}

type Props = { life: Terrace; enabled: boolean; leave: () => void; solo: () => void; presence: GamePresence };
export default function TerraceHud({ life, enabled, leave, solo, presence }: Props) {
  useSyncExternalStore(life.subscribe, life.snapshot);
  const mobile = useIsMobileUi();
  const offline = presence.status === "offline" || presence.status === "failed" || presence.status === "superseded";
  const ready = life.ready && presence.status === "online";
  const rotate = () => life.choose(life.tool, life.turns + 1);
  useEffect(() => {
    if (!enabled) return;
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.repeat ||
        life.help ||
        life.typing ||
        (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")
      )
        return;
      if (e.code === "KeyE") life.place(life.cursor || life.target);
      else if (e.code === "KeyR") life.choose(life.tool, life.turns + 1);
      else if (e.key === "Escape") leave();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [life, enabled, leave]);
  return (
    <>
      <section className="lf lt" data-mobile={mobile} aria-label="Game of Life" hidden={!enabled && !life.help}>
        <header>
          <IconButton title={tr("← Hall")} id="back" run={leave} />
          <h1>
            Game of <i>Life</i>
          </h1>
          <div className="lf-stats">
            <div>
              <small>{tr("В мире")}</small>
              <b data-life-players="">{ready ? presence.players : "–"}</b>
            </div>
            <div>
              <small>{tr("Поколение")}</small>
              <b data-life-generation="">{ready ? life.field.generation : "–"}</b>
            </div>
            <div>
              <small>{tr("Живых клеток")}</small>
              <b data-life-count="">{ready ? life.field.population : "–"}</b>
            </div>
          </div>
          <button className="lt-solo" onClick={solo}>
            {tr("Одному")}
          </button>
          <IconButton title={tr("Общее поле")} id="help" run={() => life.guide(true)} />
        </header>
        <Invite />
        <div className="lt-news" aria-live="polite">
          {!ready &&
            (offline ? <button onClick={presence.retry}>{tr("Переподключиться")}</button> : tr("Connecting…"))}
          {ready &&
            life.recent.map((drop, i) => (
              <div key={i}>
                <bdi>{drop.by}</bdi> · {labels[drop.tool]}
              </div>
            ))}
        </div>
        <footer>
          <div className="lt-hint">
            <strong>{labels[life.tool]}</strong> ·{" "}
            {mobile ? tr("Нажмите на поле") : tr("WASD — ходить · Клик — поставить · R — повернуть")}
          </div>
          <div className="lf-panel lf-tools">
            {seeds.map((tool) => (
              <button
                type="button"
                key={tool}
                data-tool={tool}
                aria-label={labels[tool]}
                title={labels[tool]}
                aria-pressed={life.tool === tool}
                onClick={() => life.choose(tool)}
              >
                <Stamp tool={tool} turns={tool === life.tool ? life.turns : 0} />
                <span>{labels[tool]}</span>
              </button>
            ))}
            <IconButton id="rotate" title={tr("Повернуть фигуру")} run={rotate} />
            <button type="button" className="lt-place" disabled={!ready} onClick={() => life.place(life.target)}>
              {tr("Добавить")}
              {!mobile && " · E"}
            </button>
          </div>
        </footer>
        {life.help && <Help life={life} />}
      </section>
      {enabled && mobile && !life.typing && <MobileControls controlsEnabled />}
    </>
  );
}
