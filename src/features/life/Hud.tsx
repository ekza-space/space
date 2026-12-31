import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import { tr } from "../../i18n";
import { shape, type Tool } from "./model";
import type { Life } from "./session";
import "./life.css";

const paths = {
  back: "M20 12H4m7-7-7 7 7 7",
  help: "M9 8a3.15 3.15 0 1 1 5 2.7Q12 12 12 14m0 3v.2M12 2a10 10 0 1 0 .01 0",
  play: "M7 4v16l13-8Z",
  pause: "M8 5v14m8-14v14",
  step: "M5 5v14l11-7zM19 5v14",
  undo: "M9 4 3 10l6 6M4 10h10q7 0 7 6v3",
  reset: "M4 4v6h6M4 10a8.4 8.4 0 1 1 1.5 7",
  rotate: "M14 4h6v6m0-6-5 5M8 5a8 8 0 1 0 11 11",
  clear: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  pen: "M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4",
  erase: "m3 14 11-11 7 7-10 10H8Zm5-5 7 7m-5 4h11",
  top: "M4 4h16v16H4zm5 0v16m6 0V4M4 9h16m0 6H4",
  home: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "m6 6 12 12M6 18 18 6",
  sprinkle: "m5 5 1 3 3 1-3 1-1 3-1-3-3-1 3-1zM15 12l1 4 4 1-4 1-1 4-1-4-4-1 4-1zm2-10v6m-3-3h6",
};
type Icon = keyof typeof paths;
function Glyph({ id }: { id: Icon }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={id === "pause" ? 3 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[id]} />
    </svg>
  );
}
export function IconButton({
  title,
  id,
  run,
  disabled = false,
}: {
  title: string;
  id: Icon;
  run: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={"lf-" + id} aria-label={title} title={title} disabled={disabled} onClick={run}>
      <Glyph id={id} />
    </button>
  );
}

export const labels = {
  glider: tr("Глайдер"),
  ship: tr("Корабль"),
  pulsar: tr("Пульсар"),
  pentomino: tr("R-пентомино"),
  gun: tr("Пушка"),
  pen: tr("Кисть"),
  erase: tr("Ластик"),
};
const descriptions = {
  glider: tr("За четыре поколения глайдер смещается на одну клетку по диагонали."),
  ship: tr("Лёгкий корабль за четыре поколения проходит две клетки по прямой."),
  pulsar: tr("Пульсар повторяет свою форму каждые три поколения."),
  pentomino: tr("Всего пять клеток. Смотрите, как долго они меняют форму."),
  gun: tr("Пушка Госпера выпускает новый глайдер каждые 30 поколений."),
  pen: tr("Проведите по полю, чтобы нарисовать живые клетки."),
  erase: tr("Проведите по полю, чтобы убрать клетки."),
};
const tools = Object.keys(labels) as Tool[];
export function Stamp({ tool, turns }: { tool: Tool; turns: number }) {
  if (tool === "pen" || tool === "erase") return <Glyph id={tool} />;
  if (tool === "gun")
    return (
      <svg viewBox="0 0 29 18" fill="currentColor" aria-hidden="true">
        <g transform={`translate(14.5 9) scale(${turns % 2 ? 0.6 : 1}) rotate(${turns * 90}) translate(-14.5 -9)`}>
          <path d="M1 7h5v5H1zM9 5h3v3H9zm0 6h3v3H9zm3-9h5v3h-5zm0 12h5v3h-5zm5-9h3v3h-3zm0 6h3v3h-3zm3-3h3v3h-3zM25 1h3v3h-3zm0 4h3v3h-3z" />
        </g>
      </svg>
    );
  const points = shape(tool, turns);
  const extent = Math.max(...points.flat().map(Math.abs)) + 0.6;
  return (
    <svg aria-hidden="true" viewBox={[-extent, -extent, 2 * extent, 2 * extent].join(" ")} fill="currentColor">
      {points.map(([x, z], i) => (
        <rect key={i} x={x - 0.44} y={z - 0.44} width=".88" height=".88" rx=".06" />
      ))}
    </svg>
  );
}

function Guide({ life }: { life: Life }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="life-guide"
      onCancel={() => life.guide(false)}
      onClick={(e) => {
        if (e.target === ref.current) life.guide(false);
      }}
    >
      <article>
        <header>
          <h2 id="life-guide">{tr("Правила Конвея")}</h2>
          <IconButton id="close" title={tr("Close")} run={() => life.guide(false)} />
        </header>
        <p>
          {tr(
            "У каждой клетки восемь соседей. Пустая оживает при трёх живых соседях. Живая выживает при двух или трёх. Остальные погибают. Все клетки обновляются одновременно.",
          )}
        </p>
        <p>
          {tr(
            "Края поля соединены. Новые клетки светятся янтарным, выжившие становятся бирюзовыми и с возрастом растут в высоту. Тёмные следы не считаются живыми.",
          )}
        </p>
        <p>
          {tr(
            "Нажмите на фигуру, затем на поле. Потяните за поле, чтобы повернуть его. Колесо или щипок меняют масштаб. Для сдвига используйте правую кнопку мыши или два пальца.",
          )}
        </p>
        <p>
          {tr(
            "Пробел — пауза, → — один шаг, R — повернуть фигуру. Отмена вернёт поле к моменту перед последней правкой.",
          )}
        </p>
        <button className="lf-experiment" onClick={() => life.experiment()}>
          <Stamp tool="glider" turns={0} />
          <span>
            {tr("Опыт на чистом поле")}
            <small>{tr("Сделайте четыре шага и проследите за глайдером.")}</small>
          </span>
        </button>
      </article>
    </dialog>
  );
}

export default function Hud({ life, enabled, leave }: { life: Life; enabled: boolean; leave: () => void }) {
  useSyncExternalStore(life.subscribe, life.snapshot);
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = area.current!;
    const size = () => {
      life.viewport = el.getBoundingClientRect();
    };
    const observer = new ResizeObserver(size);
    observer.observe(el);
    size();
    return () => observer.disconnect();
  }, [life]);
  useLayoutEffect(() => {
    if (!enabled) return;
    const key = (e: KeyboardEvent) => {
      if (
        life.help ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat ||
        (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")
      )
        return;
      if (e.code === "Space") life.toggle();
      else if (e.code === "ArrowRight") life.step();
      else if (e.code === "KeyR" && !life.brush) life.choose(life.tool, life.turns + 1);
      else if (e.code === "Escape") leave();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [life, enabled, leave]);
  const { playing, field, tool } = life;
  const zoom = (factor: number) => {
    const view = life.view;
    view.zoom = Math.min(5, Math.max(1, view.zoom * factor));
    if (view.zoom === 1) view.x = view.z = 0;
  };
  return (
    <section
      className="lf"
      aria-label="Game of Life"
      hidden={!enabled && !life.help}
      onPointerEnter={() => {
        life.cursor = null;
      }}
    >
      <header>
        <IconButton title={tr("Back")} id="back" run={leave} />
        <h1>
          Game of <i>Life</i>
        </h1>
        <div className="lf-stats">
          <div>
            <small>{tr("Поколение")}</small>
            <b data-life-generation="">{field.generation}</b>
          </div>
          <div>
            <small>{tr("Живых клеток")}</small>
            <b data-life-count="">{field.population}</b>
          </div>
        </div>
        <IconButton title={tr("Правила Конвея")} id="help" run={() => life.guide(true)} />
      </header>
      <div ref={area} className="lf-window" />
      <div className="lf-camera lf-panel">
        <IconButton id="plus" title={tr("Приблизить")} run={() => zoom(1.33)} />
        <IconButton id="minus" title={tr("Отдалить")} run={() => zoom(1 / 1.33)} />
        <IconButton id="top" title={tr("Вид сверху")} run={() => life.home(true)} />
        <IconButton id="home" title={tr("Вернуть 3D-вид")} run={() => life.home()} />
      </div>
      <footer>
        <div className="lf-hint">
          <strong>{life.brush ? labels[tool] : labels[tool] + " · " + tr("Нажмите на поле")}</strong>
          <span>{descriptions[tool]}</span>
        </div>
        <div className="lf-docks">
          <div className="lf-tools lf-panel">
            {tools.map((t) => (
              <button
                type="button"
                key={t}
                data-tool={t}
                aria-label={labels[t]}
                title={descriptions[t]}
                aria-pressed={t === tool}
                onClick={() => life.choose(t)}
              >
                <Stamp tool={t} turns={t === tool ? life.turns : 0} />
                <span>{labels[t]}</span>
              </button>
            ))}
            <IconButton
              id="rotate"
              title={tr("Повернуть фигуру")}
              disabled={life.brush}
              run={() => life.choose(tool, life.turns + 1)}
            />
          </div>
          <div className="lf-time lf-panel">
            <IconButton
              id={playing ? "pause" : "play"}
              title={playing ? tr("Пауза") : tr("Запустить")}
              run={() => life.toggle()}
            />
            <IconButton id="step" title={tr("Одно поколение")} run={() => life.step()} />
            <button
              title={tr("Поколений в секунду")}
              aria-label={tr("Поколений в секунду")}
              onClick={() => life.cycle()}
            >
              {life.speed}×
            </button>
            <div className="lf-divider" />
            <button
              type="button"
              className="lf-sprinkle"
              title={tr("Подбросить 6 глайдеров")}
              aria-label={tr("Подбросить 6 глайдеров")}
              onClick={() => life.sprinkle()}
            >
              <Glyph id="sprinkle" />
              <span>{tr("Подбросить")}</span>
            </button>
            <IconButton id="undo" title={tr("Отменить правку")} disabled={!life.canUndo} run={() => life.undo()} />
            <IconButton id="reset" title={tr("Вернуть начальную колонию")} run={() => life.reset(false)} />
            <IconButton id="clear" title={tr("Очистить поле")} run={() => life.reset(true)} />
          </div>
        </div>
      </footer>
      {life.help && <Guide life={life} />}
    </section>
  );
}
