import { useEffect, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import { digits, type Facility } from "./session";
import "./room.css";

type Props = { facility: Facility; leave: () => void; contribute: () => void; enabled: boolean };
function Arrow() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="M4 16 16 4M5 4h11v11" />
    </svg>
  );
}
function Telemetry({ facility, contribute }: Pick<Props, "facility" | "contribute">) {
  const { current: m, history } = useSyncExternalStore(facility.subscribe, facility.snapshot);
  const rows = [
    [tr("Видеокарты Ekza"), m?.officialGpu],
    [tr("Видеокарты сообщества"), m && m.gpu - m.officialGpu],
    [tr("Узлы без отчёта GPU"), m?.unreported],
    [tr("Узлы на паузе"), m?.cooling],
  ];
  const scale = Math.max(1, ...history.map((s) => s.busy + s.waiting));
  return (
    <aside aria-label={tr("Телеметрия")} className="cr-detail">
      <header>
        <h2>{tr("Телеметрия")}</h2>
        <button autoFocus onClick={() => facility.show(false)} aria-label={tr("Закрыть")}>
          ×
        </button>
      </header>
      <div className="cr-label">{tr("Видеокарты в сети")}</div>
      <strong>
        {digits(m?.gpu)} <span>GPU</span>
      </strong>
      {rows.map(([name, value]) => (
        <div key={name} className="cr-row">
          <span>{name}</span>
          <b>{digits(value as number | undefined)}</b>
        </div>
      ))}
      <div className="cr-caption">
        {tr(
          "Одна карта учитывается один раз во всех классах. Данные NVIDIA сообщают узлы. Без отчёта карта не попадает в счётчик.",
        )}
      </div>
      <div className="cr-legend">
        <span>{tr("В работе")}</span>
        <span>{tr("В очереди")}</span>
        <time>3 {tr("сек")}</time>
      </div>
      <div className="cr-plot">
        {history.map((point, i) => (
          <div
            key={i}
            style={{ height: (100 * (point.busy + point.waiting)) / scale + "%" }}
            title={point.busy + " / " + point.waiting}
          >
            <b style={{ height: (100 * point.busy) / Math.max(1, point.busy + point.waiting) + "%" }} />
          </div>
        ))}
      </div>
      <button className="cr-link" onClick={contribute}>
        {tr("Подключить компьютер")}
        <Arrow />
      </button>
      <small>{tr("Агора → Вклад → Поделиться мощностью")}</small>
    </aside>
  );
}
function Pad({ facility }: { facility: Facility }) {
  const input = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 2 - 1,
      z = ((e.clientY - box.top) / box.height) * 2 - 1;
    const d = Math.max(1, Math.hypot(x, z));
    facility.touch = { x: x / d, z: z / d };
    e.currentTarget.style.setProperty("--dx", (x / d) * 30 + "px");
    e.currentTarget.style.setProperty("--dy", (z / d) * 30 + "px");
  };
  useEffect(
    () => () => {
      facility.touch = { x: 0, z: 0 };
    },
    [facility],
  );
  return (
    <div
      className="cr-pad"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        input(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) input(e);
      }}
      onLostPointerCapture={(e) => {
        facility.touch = { x: 0, z: 0 };
        e.currentTarget.removeAttribute("style");
      }}
    >
      <i />
    </div>
  );
}
export default function Hud({ facility, leave, contribute, enabled }: Props) {
  const { current: m, panel } = useSyncExternalStore(facility.subscribe, facility.snapshot);
  useEffect(() => {
    if (!enabled) return;
    const key = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.defaultPrevented ||
        (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")
      )
        return;
      if (e.key === "Escape") facility.show(false);
      if (e.code === "KeyE") facility.show(!panel);
      if (e.code === "KeyR") facility.reset++;
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enabled, panel, facility]);
  if (!enabled) return null;
  return (
    <section className="cr-hud" aria-label={tr("Серверная")}>
      <div className="cr-top">
        <button onClick={leave} aria-label={tr("Вернуться в Portal Hall")}>
          <svg width="19" height="19" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5" fill="none">
            <path d="M9 3 2 10l7 7M2 10h16" />
          </svg>
        </button>
        <div>
          <span>EKZA / COMPUTE</span>
          <h1>{tr("Серверная")}</h1>
        </div>
      </div>
      <div className="cr-signal" data-online={!!m} role="status">
        <i />
        {m ? tr("Прямой эфир") : tr("Нет данных")}
      </div>
      <footer>
        <dl>
          {[
            [tr("В сети"), m?.gpu, "GPU"],
            [tr("Узлы"), m?.nodes],
            [tr("В работе"), m?.busy],
            [tr("Очередь"), m?.waiting],
          ].map(([label, n, unit]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {digits(n as number | undefined)} <small>{unit}</small>
              </dd>
            </div>
          ))}
        </dl>
        <div className="cr-tools">
          <button
            className="cr-center"
            aria-label={tr("Вернуть камеру")}
            title={tr("Вернуть камеру") + " (R)"}
            onClick={() => facility.reset++}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              stroke="currentColor"
              fill="none"
              strokeWidth="1.4"
            >
              <circle cx="10" cy="10" r="6" />
              <path d="M10 1v5m0 8v5M1 10h5m8 0h5" />
            </svg>
          </button>
          <button className="cr-link" onClick={() => facility.show(true)}>
            {tr("Телеметрия")}
            <Arrow />
          </button>
        </div>
      </footer>
      <p className="cr-hint">
        WASD　/　{tr("Движение")}　　 {tr("Мышь")}　/　{tr("Обзор")}
      </p>
      {!panel && <Pad facility={facility} />}
      {panel && (
        <>
          <button className="cr-dismiss" onClick={() => facility.show(false)} aria-label={tr("Закрыть")} />
          <Telemetry facility={facility} contribute={contribute} />
        </>
      )}
    </section>
  );
}
