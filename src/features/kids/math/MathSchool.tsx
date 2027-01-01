import { useState } from "react";
import Play from "../play/Play";
import { Art, Arrow, Sea } from "../play/Art";
import {
  advance,
  lessons,
  problems,
  ranges,
  recommended,
  start,
  steps,
  type Answer,
  type Lesson,
  type Limit,
  type Problem,
  type Progress,
  type Round,
} from "./course";
import { readProgress, saveProgress, lessonName, words } from "./progress";
import { t } from "./copy";
import "../play/play.css";
import "./math.css";

const animals = { count: "fish", compare: "jelly", add: "turtle", subtract: "crab" } as const;
const signs = { count: "123", compare: "< >", add: "+", subtract: "−" };
const characters = ["fish", "turtle", "jelly", "crab", "shell"] as const;
type Props = { leave: () => void; complete: () => void };
type Open = (lesson: Lesson) => void;

function MapView({
  progress,
  open,
  limit,
  setLimit,
  warmUp,
}: {
  progress: Progress;
  open: Open;
  warmUp: () => void;
  limit: Limit;
  setLimit: (n: Limit) => void;
}) {
  const next = recommended(progress, limit);
  const action = progress.rounds[next.id]
    ? t.resume
    : progress.mastered.includes(next.id)
    ? t.review
    : t.start;
  return (
    <section className="km-map">
      <h2>{t.pick}</h2>
      <div className="km-band">
        {ranges.map((n) => (
          <button type="button" key={n} data-limit={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>
            1 – {n}
            {lessons
              .filter((item) => item.limit === n)
              .every((item) => progress.mastered.includes(item.id)) && (
              <span className="km-band-done">✓</span>
            )}
          </button>
        ))}
      </div>
      <div className="km-topics">
        {lessons
          .filter((lesson) => lesson.limit === limit)
          .map((lesson) => {
            const { id, topic } = lesson;
            const round = progress.rounds[id];
            const done = progress.mastered.includes(id);
            return (
              <button type="button" key={id} data-topic={topic} data-lesson={id} onClick={() => open(lesson)}>
                <span className="km-icon" aria-hidden="true">
                  <Art name={animals[topic]} />
                  <i>{signs[topic]}</i>
                </span>
                <b>{words[topic]}</b>
                <span className="km-small">
                  {round
                    ? t.resume + " · " + round.step + "/" + steps
                    : done
                    ? "✓ " + t.review
                    : t.start + " →"}
                </span>
              </button>
            );
          })}
      </div>
      <div className="km-actions">
        <button type="button" className="km-go" onClick={() => open(next)} data-resume="">
          {action} · {lessonName(next)}
          <Arrow />
        </button>
        <button type="button" data-warmup="" className="kp-pill" onClick={warmUp}>
          {t.warmUp}
        </button>
      </div>
    </section>
  );
}

function Tank({
  lesson,
  problem,
  index,
  hint,
}: {
  lesson: Lesson;
  problem: Problem;
  index: number;
  hint: boolean;
}) {
  const { left, right } = problem;
  const { topic } = lesson;
  const compare = topic === "compare",
    subtract = topic === "subtract";
  const groups = compare || topic === "add" ? [left, right] : [left];
  const [marked, setMarked] = useState<number[]>([]);
  const two = groups.length > 1;
  const largest = Math.max(...groups);
  // Count together for sums. For comparisons each tank has its own counter.
  function toggle(id: number) {
    setMarked((old) => (old.includes(id) ? old.filter((n) => n !== id) : [...old, id]));
  }
  return (
    <div
      className="km-tanks"
      data-two={two}
      data-size={largest > 15 ? 4 : largest > 10 ? 3 : largest > 5 ? 2 : 1}
    >
      {groups.map((size, j) => {
        const offset = j ? left : 0;
        const counted = compare ? marked.filter((n) => n < left === (j === 0)) : marked;
        return (
          <div key={j} className="km-tank" role="group" aria-label={t.countOf + " " + size}>
            {size === 0 ? (
              <strong className="km-zero">0</strong>
            ) : (
              <div
                className="km-shoal"
                style={{ gridTemplateColumns: "repeat(" + Math.min(size, 5) + ",1fr)" }}
              >
                {Array.from({ length: size }, (_, i) => {
                  const id = i + offset;
                  const gone = subtract && i >= left - right;
                  const at = counted.indexOf(id);
                  const number = hint ? id + 1 - (compare ? offset : 0) : at + 1;
                  return (
                    <button
                      type="button"
                      key={id}
                      className="km-bead"
                      data-away={gone}
                      disabled={gone || hint}
                      aria-label={(gone ? t.cross : t.number) + " " + (i + 1)}
                      aria-pressed={!gone && number > 0}
                      onClick={() => toggle(id)}
                    >
                      <Art name={characters[(index + j) % characters.length]} />
                      {gone ? <i>×</i> : number > 0 && <em>{number}</em>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Exercise({
  lesson,
  p,
  round,
  next,
  answer,
}: {
  lesson: Lesson;
  p: Problem;
  round: Round;
  next: () => void;
  answer: () => void;
}) {
  const { topic } = lesson;
  const compare = topic === "compare";
  const [pick, setPick] = useState<Answer>();
  const [hint, setHint] = useState(false);
  const solved = pick === p.answer;
  const wrong = pick !== undefined && !solved;
  const result = solved ? p.answer : "?";
  const help = p.answer === "=" ? t.equal : t.tip[topic];
  const equation = compare
    ? [p.left, result, p.right]
    : topic === "count"
    ? null
    : [p.left, topic === "add" ? "+" : "−", p.right, "=", result];
  function choose(n: Answer) {
    if (solved) return;
    setPick(n);
    if (n === p.answer) answer();
  }
  return (
    <section className="km-puzzle">
      <div className="km-row">
        <strong>
          {round.step + 1} / {steps}
        </strong>
        <h2>{t.prompt[topic]}</h2>
        <button type="button" data-hint="" aria-pressed={hint} onClick={() => setHint(!hint)}>
          {t.hint}
        </button>
      </div>
      {equation && <div className="km-equation">{equation.join(" ")}</div>}
      <Tank lesson={lesson} index={round.step} problem={p} hint={hint} />
      <div className="km-answers">
        {p.options.map((n) => (
          <button
            type="button"
            key={n}
            data-answer={n}
            disabled={solved}
            aria-label={typeof n === "string" ? t.signs[n] : String(n)}
            onClick={() => choose(n)}
            data-feedback={pick !== n ? "" : solved ? "ok" : "retry"}
          >
            {n}
            {typeof n === "string" && <small>{t.signs[n]}</small>}
          </button>
        ))}
      </div>
      <div role="status" className="km-response">
        {solved ? (
          <>
            <b>✓ {t.good}</b>
            <button type="button" className="km-go" data-next="" autoFocus onClick={next}>
              {t.next}
              <Arrow />
            </button>
          </>
        ) : (
          <span>
            {wrong ? t.retry + " " : ""}
            {hint || wrong ? help : compare ? t.pair : t.tally}
          </span>
        )}
      </div>
    </section>
  );
}

export default function MathSchool({ leave, complete }: Props) {
  const [progress, setProgress] = useState(readProgress);
  const [warmUp, setWarmUp] = useState(false);
  const [limit, setLimit] = useState<Limit>(() => recommended(progress).limit);
  const [session, setSession] = useState<{ lesson: Lesson; round: Round } | null>(null);
  const lesson = session?.lesson;
  const upcoming = recommended(progress);
  const finished = lesson && !progress.rounds[lesson.id];
  const all = progress.mastered.length === lessons.length && !progress.rounds[upcoming.id];
  function store(p: Progress) {
    setProgress(p);
    saveProgress(p);
  }
  const open: Open = (lesson) => {
    const p = start(progress, lesson.id, Math.floor(Math.random() * 4294967296));
    store(p);
    setLimit(lesson.limit);
    setSession({ lesson, round: p.rounds[lesson.id]! });
  };
  function solve() {
    if (!lesson) return;
    const p = advance(progress, lesson.id);
    store(p);
    if (!p.rounds[lesson.id]) complete();
  }
  if (warmUp) return <Play game="math" leave={leave} complete={complete} />;
  return (
    <div className="kp-ui km-school">
      <Sea />
      <header>
        {lesson ? (
          <button type="button" className="kp-pill" data-menu="" onClick={() => setSession(null)}>
            <Arrow back />
            {t.menu}
          </button>
        ) : (
          <button type="button" className="kp-pill" data-leave="" onClick={leave}>
            <Arrow back />
            Ekza Kids
          </button>
        )}
        <h1>{lesson ? lessonName(lesson) : t.title}</h1>
        <span
          className="km-score"
          aria-label={t.lesson + " " + progress.mastered.length + " " + t.of + " " + lessons.length}
        >
          <Art name="star" />
          {progress.mastered.length}/{lessons.length}
        </span>
      </header>
      <div className="km-stage">
        {!lesson ? (
          <MapView
            warmUp={() => setWarmUp(true)}
            progress={progress}
            open={open}
            limit={limit}
            setLimit={setLimit}
          />
        ) : finished ? (
          <section className="km-won">
            <Art name="star" />
            <h2 role="status">{all ? t.all : t.won}</h2>
            <strong>
              {lessonName(lesson)} · {steps}/{steps}
            </strong>
            <div>
              {!all && (
                <button
                  type="button"
                  className="km-go"
                  data-continue=""
                  autoFocus
                  onClick={() => open(upcoming)}
                >
                  {t.nextLesson}
                  <Arrow />
                </button>
              )}
              <button type="button" className="kp-pill" onClick={() => open(lesson)}>
                {t.again}
              </button>
            </div>
          </section>
        ) : (
          <Exercise
            key={lesson.id + "-" + session.round.step}
            lesson={lesson}
            round={session.round}
            p={problems(lesson, session.round.seed)[session.round.step]}
            answer={solve}
            next={() => setSession({ lesson, round: progress.rounds[lesson.id]! })}
          />
        )}
      </div>
    </div>
  );
}
