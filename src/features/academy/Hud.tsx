import StudyHall, { type Panel } from "./StudyHall";
import { tr, locale } from "../../i18n";
import { embedded } from "./embedded";
import { lazy, Suspense, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import "@fontsource-variable/manrope";
import "./academy.css";
import "./theatre/theatre.css";
import "./piano/conservatory.css";
import { startGuide } from "./guide";
import { Icon } from "./Icon";
// The academy is already lazy. Keep the lesson and its interactive exercise
// together so an open class can start the radar even after a new deployment.
import RadarConsole from "./radar/Console";
import { lessons, fmt, reading, nextLesson, type Academy, type Room } from "./session";
const ChessHud = lazy(() => import("./chess/ChessHud"));
const PianoHud = lazy(() => import("./piano/PianoHud"));

function LessonHud({ session: s }: { session: Academy }) {
  const { lesson: i, x, caption, volume, quiz, answer } = useSyncExternalStore(s.subscribe, s.snapshot);
  useEffect(() => () => s.cancelGuide?.(), [s]);
  const item = lessons[i],
    { exercise } = item;
  const [panel, set] = useState<Panel>(null);
  const correct = answer === exercise.answer;
  const select = (index: number) => {
    s.select(index);
    set(null);
  };
  const next = () => select(nextLesson(i));
  const toggle = (p: typeof panel) => set(panel === p ? null : p);
  return (
    <>
      <div className="ac-float ac-glass">
        <button className="ac-radar" onClick={() => s.go("#duel")}>
          {tr("Башни 3D")}
        </button>
        {!embedded && <button title="Game of Life" aria-label="Game of Life" onClick={() => s.go("#life")}>
          <svg viewBox="0 0 23 23" fill="currentColor" aria-hidden="true">
            <path d="M8 0h7v7H8zm8 8h7v7h-7zM0 16h7v7H0zm8 0h7v7H8zm8 0h7v7h-7z"/>
          </svg>
          <span>Game of Life</span>
        </button>}
        <button className="ac-practice" onClick={() => s.go("#radar")} aria-label={tr("Играть в Перехват")}>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M12 12 20 4M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M11 12a1 1 0 1 1 2 0 1 1 0 1 1-2 0" />
          </svg>
          {tr("Перехват")}
        </button>
        <button
          title={tr("Объяснение и построение")}
          aria-label={tr("Объяснение")}
          aria-pressed={!!caption}
          onClick={() => (caption ? s.cancelGuide?.() : startGuide(s))}
        >
          <Icon id={caption ? "pause" : "play"} />
          <span>{caption ? tr("Стоп") : tr("Объяснение")}</span>
        </button>
        <button
          title={tr("Вынести график с доски")}
          aria-label={tr("Объёмный график")}
          aria-pressed={volume}
          onClick={() => s.change({ volume: !volume })}
        >
          <Icon id="cube" />
        </button>
        <button title={tr("Конспект")} onClick={() => toggle("notes")} aria-pressed={panel === "notes"}>
          <Icon id="book" />
          <span>{tr("Конспект")}</span>
        </button>
      </div>
      <StudyHall s={s} panel={panel} set={set} />
      <section className="ac-panel ac-glass">
        <div className="ac-lesson">
          <button className="ac-title" onClick={() => toggle("list")} aria-label={tr("Выбрать тему")}>
            <small>
              {quiz ? tr("Задача") : tr("Лекция")} {String(item.module).padStart(2, "0")} / {lessons.length}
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
                  {correct ? tr("Верно!") + " " + item.solution : exercise.hint}
                </p>
              )}
            </div>
          )}
        </div>
        {quiz ? (
          <div className="ac-tools">
            <button className="ac-minimal" onClick={() => s.change({ quiz: false, answer: null })}>
              <Icon id="prev" />
              {tr("К графику")}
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
                {item.module === 28 ? tr("К началу") : tr("Дальше")}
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
                aria-label={i === 2 ? tr("Правая граница") : tr("Точка на графике")}
                type="range"
                min={item.min}
                max={item.max}
                value={x}
                step={item.step}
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
              {tr("К задаче")}
              <Icon id="next" />
            </button>
          </div>
        )}
      </section>
    </>
  );
}

type Props = { teacherButton?: React.ReactNode; session: Academy; room: Room; enabled: boolean; leave?: () => void };
const MuseumHud = lazy(() => import("./chess/museum/Hud"));
const TowerHud = lazy(() => import("./duel/Hud"));
export default function AcademyHud(props: Props) {
  if (props.room === "museum")
    return (
      <Suspense fallback={null}>
        <MuseumHud key={location.hash} {...props} />
      </Suspense>
    );
  if (props.room === "duel")
    return (
      <Suspense fallback={null}>
        <TowerHud {...props} />
      </Suspense>
    );
  if (props.room === "radar") return <RadarConsole {...props} />;
  return <ClassroomHud {...props} />;
}
function ClassroomHud({ session: s, room, enabled, leave, teacherButton }: Props) {
  const { focus, notice, xr, roster, listening, pianoRoom } = useSyncExternalStore(s.subscribe, s.snapshot);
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
      className={
        "ac-root " + (music ? "ac-music" : chess ? "ac-chess" : "ac-theatre") +
        (music && pianoRoom === "conservatory" ? " ac-conservatory" : "") +
        (focus ? " ac-focus" : "")
      }
      lang={locale}
      hidden={xr}
    >
      <header className="ac-top">
        {leave ? (
          <button
            className="ac-home ac-glass"
            onClick={leave}
            aria-label={embedded ? tr("К мирам") : tr("Вернуться в Portal Hall")}
          >
            <Icon id="back" />
            <span>
              EKZA SPACE
              {roster && room !== "math" && (
                <small className="ac-online">
                  {roster.online
                    ? tr("В зале ·") +
                      " " +
                      (Object.keys(roster.peers).filter((id) => id !== roster.id).length + 1)
                    : tr("Нет связи")}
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
        {music && (
          <label className="vp-venue ac-glass" title={tr("Интерьер зала")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M2 8h20L12 3 2 8Zm3 2v8m5-8v8m4-8v8m5-8v8M2 21h20" />
            </svg>
            <select
              aria-label={tr("Интерьер зала")}
              value={pianoRoom}
              onChange={(e) => {
                s.setPianoRoom(e.target.value === "orbit" ? "orbit" : "conservatory");
                e.target.blur();
              }}
            >
              <option value="conservatory">{tr("Консерватория")}</option>
              <option value="orbit">{tr("Орбита")}</option>
            </select>
          </label>
        )}
        {(!roster || (room !== "math" && !music)) && (
          <nav className="ac-glass" aria-label={tr("Залы")}>
            <button aria-pressed={room === "math"} onClick={() => s.go("#academy")}>
              <Icon id="math" />
              {tr("Лекторий")}
            </button>
            <button aria-pressed={music} onClick={() => s.go("#piano")}>
              <Icon id="keys" />
              {tr("Рояль")}
            </button>
            <button aria-pressed={chess} onClick={() => !chess && s.toChess()}>
              <Icon id="chess" />
              {tr("Шахматы")}
            </button>
          </nav>
        )}
        {(!music || !listening) && (
          <div className="ac-view ac-glass">
            {teacherButton}
            <button
              aria-label={
                focus
                  ? tr("Общий план")
                  : chess
                    ? tr("Вид сверху")
                    : music
                      ? tr("Вид от первого лица")
                      : tr("Приблизить доску")
              }
              title={
                focus
                  ? tr("Общий план")
                  : chess
                    ? tr("Вид сверху")
                    : music
                      ? tr("Сесть за клавиши")
                      : tr("Приблизить доску")
              }
              onClick={() => {
                if (chess && s.match?.snapshot().zoom) s.match.stopZoom();
                s.change({ focus: !focus });
              }}
            >
              <Icon id={focus ? "collapse" : "expand"} />
            </button>
            {!embedded && (
              <button
                title={tr("Открыть в VR")}
                aria-label={tr("Открыть в VR")}
                onClick={() => void s.enterVR?.()}
              >
                <Icon id="vr" />
                <span>VR</span>
              </button>
            )}
          </div>
        )}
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
