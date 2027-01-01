import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import { cycleMinutes, modes, type LightMode } from "./lightCycle";
import { styles } from "./season";
import type { HallSession } from "./navigation";

function Icon({ mode }: { mode: LightMode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {mode === "night" ? <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" /> : <>
        <circle cx="12" cy="12" r="5" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
        {mode === "auto" && <path d="M12 7a5 5 0 0 0 0 10Z" fill="currentColor" />}
      </>}
    </svg>
  );
}

export function LightPicker({ session }: { session: HallSession }) {
  const { lightMode, style, season, snow } = useSyncExternalStore(session.subscribe, session.snapshot);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const labels = { auto: tr("Авто"), day: tr("День"), night: tr("Ночь") };
  const themes = {
    auto: tr("Авто"), meadow: tr("Поляна"), "festive-meadow": tr("Поляна с ёлкой"),
    "new-year": tr("Зимняя ёлка"), christmas: tr("Рождество"),
  };
  const title = tr("Время суток");
  const theme = tr("Стиль зала");

  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div ref={root} className="hall-light">
    <button ref={trigger} type="button" onClick={() => setOpen(!open)}
      aria-expanded={open} aria-label={title} title={title + " · " + labels[lightMode] + " · " + themes[season]}>
      <Icon mode={lightMode} />
    </button>
    {open && <div role="group" aria-label={title} className="hall-light-panel">
      <strong>{title}</strong>
      <div>
        {modes.map(mode => <button key={mode} type="button" aria-pressed={mode === lightMode}
          onClick={() => {
            session.setLightMode(mode);
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
          }}>
          <Icon mode={mode} />{labels[mode]}
        </button>)}
      </div>
      <small>{tr("Авто · полный цикл за {0} минут", cycleMinutes)}</small>
      <section className="hall-season" role="group" aria-label={theme}>
        <strong>{theme}</strong>
        <div>
          {styles.map(option => <button key={option} type="button" aria-pressed={option === style}
            onClick={() => session.setStyle(option)}>
            {themes[option]}
          </button>)}
        </div>
        <label>
          <input type="checkbox" checked={season !== "meadow" && snow} disabled={season === "meadow"}
            onChange={() => session.setStyle(style, !snow)} />
          {tr("Снегопад")}
          <small>{themes[season]}</small>
        </label>
      </section>
    </div>}
  </div>;
}
