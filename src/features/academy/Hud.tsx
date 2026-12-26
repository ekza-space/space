import { embedded } from "./embedded";
import { lazy, Suspense, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import "@fontsource/caveat/600.css";
import "./academy.css";
import { startGuide } from "./guide";
import { Icon } from "./Icon";
import { lessons, fmt, reading, type Academy, type Room } from "./session";
const ChessHud = lazy(() => import("./chess/ChessHud"));
const PianoHud = lazy(() => import("./piano/PianoHud"));

function LessonHud({ session: s }: { session: Academy }) {
  const {
    lesson: i,
    x,
    caption,
    volume,
    quiz,
    answer,
    passed,
  } = useSyncExternalStore(s.subscribe, s.snapshot);
  useEffect(() => () => s.cancelGuide?.(), [s]);
  const item = lessons[i],
    { exercise } = item;
  const [panel, set] = useState<"notes" | "list" | null>(null);
  const correct = answer === exercise.answer;
  const select = (index: number) => {
    s.select(index);
    set(null);
  };
  const next = () => select((i + 1) % lessons.length);
  const toggle = (p: typeof panel) => set(panel === p ? null : p);
  return (
    <>
      <div className="ac-float ac-glass">
        <button className="ac-radar" onClick={() => s.go("#duel")}>Башни 3D</button>
        <button className="ac-practice" onClick={() => s.go("#radar")} aria-label="Играть в Перехват">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M12 12 20 4M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M11 12a1 1 0 1 1 2 0 1 1 0 1 1-2 0"/>
          </svg>
          Перехват
        </button>
        <button
          title="Объяснение и построение"
          aria-label="Объяснение"
          aria-pressed={!!caption}
          onClick={() => (caption ? s.cancelGuide?.() : startGuide(s))}
        >
          <Icon id={caption ? "pause" : "play"} />
          <span>{caption ? "Стоп" : "Объяснение"}</span>
        </button>
        <button
          title="Вынести график с доски"
          aria-label="Объёмный график"
          aria-pressed={volume}
          onClick={() => s.change({ volume: !volume })}
        >
          <Icon id="cube" />
        </button>
        <button title="Конспект" onClick={() => toggle("notes")} aria-pressed={panel === "notes"}>
          <Icon id="book" />
          <span>Конспект</span>
        </button>
      </div>
      {panel && (
        <aside className="ac-pop ac-glass">
          <header>
            <small>Simple Math · Модули 25–27</small>
            <button aria-label="Закрыть" onClick={() => set(null)}>
              <Icon id="close" />
            </button>
          </header>
          {panel === "list" ? (
            <>
              <h2>Математический анализ</h2>
              {lessons.map((l, j) => (
                <button className="ac-row" key={j} onClick={() => select(j)} aria-pressed={j === i}>
                  0{j + 1}　{l.title} {passed.includes(j) ? <Icon id="check" /> : <Icon id="next" />}
                </button>
              ))}
            </>
          ) : (
            <>
              <h2>{item.title}</h2>
              <p>{item.notes}</p>
              {!embedded && (
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href={
                    "https://math.wotori.io/learning/algebra-5-11/module-" + (25 + i) + "/" + exercise.lesson
                  }
                >
                  Полный урок в «Счётно» ↗
                </a>
              )}
            </>
          )}
        </aside>
      )}
      <section className="ac-panel ac-glass">
        <div className="ac-lesson">
          <button className="ac-title" onClick={() => toggle("list")} aria-label="Выбрать тему">
            <small>
              {quiz ? "Задача" : "Лекция"} 0{i + 1} / 03
            </small>
            <strong>
              {item.title}
              <Icon id="down" />
            </strong>
          </button>
          {!quiz ? (
            <p aria-live="polite">{caption || item.talk}</p>
          ) : (
            <div aria-live="polite">
              <b>{exercise.text}</b>
              {answer !== null && (
                <p className={correct ? "ac-ok" : "ac-warn"}>
                  {correct ? "Верно! " + item.solution : exercise.hint}
                </p>
              )}
            </div>
          )}
        </div>
        {quiz ? (
          <div className="ac-tools">
            <button className="ac-minimal" onClick={() => s.change({ quiz: false, answer: null })}>
              <Icon id="prev" />К графику
            </button>
            {item.options.map((n) => (
              <button
                key={n}
                className={"ac-answer " + (answer === n ? (correct ? "ac-ok" : "ac-warn") : "")}
                onClick={() => s.answer(n)}
              >
                {fmt(n)}
              </button>
            ))}
            {correct && (
              <button className="ac-primary" onClick={next}>
                {i === 2 ? "К началу" : "Дальше"}
                <Icon id="next" />
              </button>
            )}
          </div>
        ) : (
          <div className="ac-tools">
            <label className="ac-range">
              <b>
                {i === 2 ? "b" : "x"} = {fmt(x)}
              </b>
              <input
                aria-label={i === 2 ? "Правая граница" : "Точка на графике"}
                type="range"
                min={item.min}
                max={item.max}
                value={x}
                step=".1"
                onChange={(e) => s.move(+e.target.value)}
              />
              <output>{reading(i, x)}</output>
            </label>
            <button
              className="ac-primary"
              onClick={() => {
                set(null);
                s.cancelGuide?.();
                s.change({ quiz: true, answer: null });
              }}
            >
              К задаче
              <Icon id="next" />
            </button>
          </div>
        )}
      </section>
    </>
  );
}

type Props = { session: Academy; room: Room; enabled: boolean; leave?: () => void };
const RadarConsole = lazy(() => import("./radar/Console"));
const TowerHud = lazy(() => import("./duel/Hud"));
export default function AcademyHud(props: Props) {
  if (props.room === "duel") return (
    <Suspense fallback={null}><TowerHud {...props} /></Suspense>
  );
  return props.room === "radar" ? (
    <Suspense fallback={null}><RadarConsole {...props} /></Suspense>
  ) : <ClassroomHud {...props} />;
}
function ClassroomHud({ session: s, room, enabled, leave }: Props) {
  const { focus, notice, xr, roster } = useSyncExternalStore(s.subscribe, s.snapshot);
  const music = room === "piano",
    chess = room === "chess";
  useLayoutEffect(() => {
    s.change({ focus: false, notice: "" });
  }, [s, room]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => s.change({ notice: "" }), 6000);
    return () => clearTimeout(id);
  }, [s, notice]);
  return (
    <div
      className={"ac-root " + (music ? "ac-music" : chess ? "ac-chess" : "") + (focus ? " ac-focus" : "")}
      lang="ru"
      hidden={xr}
    >
      <header className="ac-top">
        {leave ? (
          <button
            className="ac-home ac-glass"
            onClick={leave}
            aria-label={embedded ? "К мирам" : "Вернуться в Portal Hall"}
          >
            <Icon id="back" />
            <span>
              EKZA SPACE
              {roster && (
                <small className="ac-online">
                  {roster.online
                    ? "В зале · " + (Object.keys(roster.peers).filter((id) => id !== roster.id).length + 1)
                    : "Нет связи"}
                </small>
              )}
            </span>
          </button>
        ) : (
          <span className="ac-logo">
            <svg
              width="35"
              height="35"
              viewBox="0 0 32 32"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            >
              <circle cx="16" cy="6" r="3" fill="currentColor" />
              <path d="M5 22a11 11 0 0 1 22 0M12 28v-8a4 4 0 0 1 8 0v8" />
            </svg>
            <span>EKZA SPACE</span>
          </span>
        )}
        <nav className="ac-glass" aria-label="Залы">
          <button aria-pressed={room === "math"} onClick={() => s.go("#academy")}>
            <Icon id="math" />
            Лекторий
          </button>
          <button aria-pressed={music} onClick={() => s.go("#piano")}>
            <Icon id="keys" />
            Рояль
          </button>
          <button aria-pressed={chess} onClick={() => !chess && s.toChess()}>
            <Icon id="chess" />
            Шахматы
          </button>
        </nav>
        <div className="ac-view ac-glass">
          <button
            aria-label={
              focus ? "Общий план" : chess ? "Вид сверху" : music ? "Вид от первого лица" : "Приблизить доску"
            }
            title={
              focus ? "Общий план" : chess ? "Вид сверху" : music ? "Сесть за клавиши" : "Приблизить доску"
            }
            onClick={() => s.change({ focus: !focus })}
          >
            <Icon id={focus ? "collapse" : "expand"} />
          </button>
          {!embedded && (
            <button title="Открыть в VR" aria-label="Открыть в VR" onClick={() => void s.enterVR?.()}>
              <Icon id="vr" />
              <span>VR</span>
            </button>
          )}
        </div>
      </header>
      {notice && (
        <div role="status" className="ac-notice ac-glass">
          {notice}
        </div>
      )}
      {chess ? (
        <Suspense fallback={null}>
          <ChessHud session={s} enabled={enabled} />
        </Suspense>
      ) : music ? (
        <Suspense fallback={null}>
          <PianoHud session={s} enabled={enabled} />
        </Suspense>
      ) : (
        <LessonHud session={s} />
      )}
    </div>
  );
}
