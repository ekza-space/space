import { tr, locale } from "../../../i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Academy } from "../session";
import { embedded } from "../embedded";
import { flight } from "./session";
import {
  type Flight,
  type Snapshot,
  routes,
  number,
  formula,
  equation,
  hint,
  freeFlight,
  running,
} from "./flight";
import Scope from "./Scope";
import { Guide } from "./Guide";
import { scanner } from "./sound";
import "./radar.css";

type Props = { session: Academy; leave?: () => void; enabled: boolean };
function Glyph({
  id,
}: {
  id: "back" | "sound" | "mute" | "launch" | "close" | "guide" | "pause" | "scope" | "list" | "restart";
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      width="21"
      height="21"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={
          {
            back: "M19 12H4m7-7-7 7 7 7",
            sound: "M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 5q6 7 0 14",
            mute: "M3 9h4l5-4v14l-5-4H3ZM16 9l6 6M22 9l-6 6",
            launch:
              "M9 15 6 12Q12 2 21 3q1 9-9 15Zm-3-3H2l4-5h4m2 11v4l5-4v-4M7 17l-4 4M15 8a1 1 0 1 0 1 2 1 1 0 1 0-1-2",
            close: "M6 6l12 12M6 18 18 6",
            pause: "M8 5v14M16 5v14",
            guide: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
            scope: "M12 12 20 4M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M11 12a1 1 0 1 1 2 0 1 1 0 1 1-2 0",
            list: "M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12",
            restart: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
          }[id]
        }
      />
    </svg>
  );
}
function Stars({ count }: { count: number }) {
  return (
    <span className="rd-stars" aria-label={(tr("Звёзд") + " ") + count + (" " + tr("из 3"))}>
      <b>{"★".repeat(count)}</b>
      {"★".repeat(3 - count)}
    </span>
  );
}

function Notes({ s }: { s: Snapshot }) {
  const { curve: q, phase, route: r } = s;
  const read1 = phase !== "first",
    read2 = read1 && phase !== "sweep" && phase !== "second";
  return (
    <div className="rd-log">
      <div>
        <small>{tr("Известно")}</small>
        <strong>a = {number(q.a)}</strong>
      </div>
      <div data-on={read1}>
        <small>{tr("Замер 01")}</small>
        <strong>h(0) = {read1 ? r.h0 : "?"}</strong>
      </div>
      <div data-on={read2}>
        <small>{tr("Замер 02")}</small>
        <strong>h(1) = {read2 ? r.h1 : "?"}</strong>
      </div>
    </div>
  );
}
function Instrument({ s }: { s: Snapshot }) {
  const q = s.curve;
  const tip = {
    first: tr("По двум точкам можно провести много парабол. Радар уже знает a, поэтому двух замеров хватит."),
    sweep: tr("Пока ракета летит, часы радара отсчитывают один такт."),
    second: tr("Время t = 0 обнуляет оба слагаемых с t. Остаётся только начальная высота c."),
    decode: tr("Всего три коэффициента. Радар передал a, первый замер дал c. Второй поможет найти b."),
    disc: tr("Уравнение h(t) = H описывает встречи. D показывает, сколько у него действительных корней."),
    retune: tr("Выше вершины поле не пересечёт траекторию. В самой вершине будет одно касание."),
    aim: tr("Нажми на график или сдвинь ползунок. Кольцо показывает, где и когда включится ловушка."),
    fly: tr("Место встречи — общая точка параболы и прямой поля."),
    hit: tr("Попробуй изменить высоту в лаборатории. Сколько точек встречи останется?"),
    miss: tr("Повтор начнётся с первого такта. Можно исправить расчёт на той же траектории."),
  }[s.phase];
  const dx = 23 * ((s.at / q.end) * 2 - 1),
    dy = -19 * (q.height(s.at) / q.max);
  return (
    <div className="rd-instrument">
      <svg viewBox="-36 -36 72 72" aria-hidden="true">
        <g fill="none" stroke="#76e3da" strokeWidth=".7" opacity=".47">
          {[10, 20, 30].map((r) => (
            <circle key={r} r={r} />
          ))}
          <path d="M-33 0H33M0 -33V33" />
        </g>
        <g className="rd-sweep">
          <path d="M0 0L0 -30A30 30 0 0 1 26 -15Z" fill="#68ffd724" />
          <path d="M0 0L26 -15" stroke="#68ffd7" />
        </g>
        <circle cx={dx} cy={dy} fill="#ffdb7b" r={3} />
      </svg>
      <div>
        <small>{tr("Как это работает")}</small>
        <p>{tip}</p>
      </div>
    </div>
  );
}
function Solution({ s }: { s: Snapshot }) {
  const q = s.curve;
  return (
    <div className="rd-work">
      <div>h(t) = {formula(q)}</div>
      <div>{equation(q)}</div>
      <div>
        D = {q.b}² − 4 · ({number(q.a)}) · ({number(q.c - q.field)}) = {number(q.d)}
      </div>
      {q.d >= 0 && (
        <div>
          t = (−{q.b} ± {number(Math.sqrt(q.d))}) / ({number(2 * q.a)}) = {q.roots.map(number).join((" " + tr("или") + " "))}
        </div>
      )}
    </div>
  );
}
function Task({ s, game, ping }: { s: Snapshot; game: Flight; ping: ReturnType<typeof scanner>["ping"] }) {
  const { curve: q, phase, target, wrong, route: r } = s;
  const n = s.index;
  const right = phase === "decode" ? q.b : phase === "disc" ? q.d : q.max;
  const over = phase === "hit" || phase === "miss";
  const aim = phase === "aim" || phase === "fly";
  const scan = phase === "first" || phase === "second" || phase === "sweep";
  const offset = q.height(target) - q.field;
  const hintText =
    wrong !== undefined
      ? phase === "decode"
        ? (tr("При t = 1 получаем a + b + c =") + " ") + r.h1 + tr(". Вычитание отрицательного a даёт плюс.")
        : phase === "disc"
          ? tr("Сначала вычти H из c. Оба множителя в a · (c − H) отрицательны, поэтому произведение положительно.")
          : wrong > q.max
            ? tr("Поле всё ещё выше вершины.")
            : tr("Это даст два пересечения. Подними поле до вершины.")
      : null;
  const message =
    phase === "first"
      ? (tr("Поймай почтовую ракету на высоте") + " ") +
        q.field +
        tr(". Сними два показания радара, чтобы предсказать её путь.")
      : phase === "sweep"
        ? tr("Следим за ракетой до следующего такта…")
        : phase === "second"
          ? (tr("В нулевой такт h(0) = c =") + " ") + r.h0 + tr(". Теперь измерь высоту через один такт.")
          : phase === "decode"
            ? tr("Подставь t = 1. Получится h(1) = a + b + c. Какой коэффициент b?")
            : phase === "disc"
              ? (tr("Приравняй высоту полю H =") + " ") + q.field + tr(". Чему равен дискриминант уравнения?")
              : phase === "retune"
                ? "D = " + number(q.d) + tr(". Поле слишком высоко. На какой высоте оно коснётся вершины?")
                : phase === "fly"
                  ? tr("Ловушка включена. Проверяем, встретятся ли ракета и поле.")
                  : phase === "aim"
                    ? q.d === 0
                      ? tr("D = 0. Единственный шанс в вершине.")
                      : q.roots[0] <= s.at
                        ? tr("Первый корень уже в прошлом. Вычисли второй.")
                        : "D = " + q.d + tr(". Есть два такта встречи. Выбери один из них.")
                    : phase === "hit"
                      ? (tr("При t =") + " ") +
                        number(target) +
                        (" " + tr("высота равна") + " ") +
                        number(q.field) +
                        tr(". Посылка доставлена на Параболу!")
                      : s.expired
                        ? tr("Для перехвата уже поздно. Вернись на первый такт и попробуй с замедлением.")
                        : (tr("При t =") + " ") +
                          number(target) +
                          (" " + tr("ракета на") + " ") +
                          number(Math.abs(offset)) +
                          (offset > 0 ? (" " + tr("выше")) : (" " + tr("ниже"))) +
                          (" " + tr("поля. Сдвинь прицел на один из корней."));
  const title =
    phase === "first"
      ? tr("Поймай ракету")
      : phase === "sweep"
        ? tr("Есть сигнал")
        : phase === "second"
          ? tr("Второй замер")
          : phase === "decode"
            ? tr("Восстанови путь")
            : phase === "disc"
              ? tr("Вычисли D")
              : phase === "retune"
                ? tr("Перестрой поле")
                : phase === "aim"
                  ? tr("Назначь такт")
                  : phase === "fly"
                    ? tr("Перехват…")
                    : phase === "hit"
                      ? tr("Точно в цель!")
                      : s.expired
                        ? tr("Время вышло")
                        : tr("Мимо поля");
  return (
    <>
      <div className="rd-task" aria-live="polite">
        <h2>
          {title}
          {phase === "hit" && <Stars count={s.stars} />}
        </h2>
        <p>{message}</p>
      </div>
      {!over && !aim && <Notes s={s} />}
      {scan && (
        <>
          <div className="rd-eq">h(t) = at² + bt + c</div>
          <button
            className="rd-main"
            disabled={phase === "sweep"}
            onClick={() => {
              ping("scan");
              game.scan();
            }}
          >
            <Glyph id="scope" />
            {phase === "first" ? tr("Первый замер") : phase === "sweep" ? tr("Сканирование…") : tr("Второй замер")}
          </button>
          <p className="rd-detail">
            {n === 0
              ? tr("Первые два полёта без таймера.")
              : n === 1
                ? tr("Прогноз траектории поможет найти касание.")
                : n === 2
                  ? tr("Новый прибор · регулятор высоты")
                  : n === 3
                    ? tr("Новый прибор · прогноз до расчёта D")
                    : n === 4
                      ? tr("Точная наводка · полтакта")
                      : tr("Новые данные при каждом запуске.")}
          </p>
        </>
      )}
      {running(s) && !aim && (
        <>
          <div className="rd-eq">
            {phase === "decode" ? (
              <>
                b = {r.h1} − ({number(q.a)}) − {q.c}
              </>
            ) : phase === "disc" ? (
              <>
                {equation(q)}
                <small>
                  D = {q.b}² − 4 · ({number(q.a)}) · ({number(q.c - q.field)})
                </small>
              </>
            ) : (
              <>
                h(t) = {formula(q)}
                <small>{tr("t вершины = −b / (2a)")}</small>
              </>
            )}
          </div>
          <div className="rd-options">
            {s.choices.map((v) => (
              <button
                key={v}
                data-error={wrong === v}
                onClick={() => {
                  ping(v === right ? "ok" : "no");
                  game.answer(v);
                }}
              >
                {number(v)}
              </button>
            ))}
          </div>
          {hintText && (
            <div className="rd-warn" role="status">
              {hintText}
            </div>
          )}
        </>
      )}
      {aim && (
        <>
          <div className="rd-eq">
            {equation(q)}
            <small>
              t = (−{q.b} ± √{q.d}) / ({number(2 * q.a)})
            </small>
          </div>
          <div className="rd-adjust">
            <button
              aria-label={tr("На полтакта раньше")}
              disabled={phase === "fly" || !target}
              onClick={() => game.aim(target - 0.5)}
            >
              −
            </button>
            <label>
              t = {number(target)}
              <input
                type="range"
                aria-label={tr("Такт перехвата")}
                min={0}
                max={q.end}
                step={0.5}
                value={target}
                disabled={phase === "fly"}
                onChange={(e) => game.aim(+e.target.value)}
              />
            </label>
            <button
              aria-label={tr("На полтакта позже")}
              disabled={phase === "fly" || target === q.end}
              onClick={() => game.aim(target + 0.5)}
            >
              +
            </button>
          </div>
          <button
            className="rd-main"
            disabled={phase === "fly" || target <= s.at}
            onClick={() => {
              ping("fly");
              game.launch();
            }}
          >
            <Glyph id="launch" />
            {phase === "fly" ? tr("В полёте") : target <= s.at ? tr("Выбери будущий такт") : tr("Перехватить")}
          </button>
        </>
      )}
      {running(s) &&
        (s.hint ? (
          <div className="rd-hint">{hint(s)}</div>
        ) : (
          <button className="rd-text" onClick={() => game.reveal()}>
            {tr("Подсказка · −1 ★")}
          </button>
        ))}
      {over && (
        <>
          <Solution s={s} />
          <button
            className="rd-main"
            onClick={() => (phase === "hit" ? game.select(Math.min(freeFlight, n + 1)) : game.retry())}
          >
            {phase === "hit"
              ? n === freeFlight
                ? tr("Новая траектория")
                : n === freeFlight - 1
                  ? tr("Свободный полёт")
                  : tr("Следующий уровень")
              : tr("Повторить попытку")}{" "}
            →
          </button>
          {phase === "hit" && (
            <p className="rd-detail">
              {s.saved ? tr("Лучший результат сохранён на устройстве.") : tr("Звёзды доступны до выхода из игры.")}
            </p>
          )}
          <button className="rd-text" onClick={() => game.select(n)}>
            <Glyph id="restart" /> {tr("С начала уровня")}
          </button>
        </>
      )}
    </>
  );
}

export default function RadarConsole({ session, leave, enabled }: Props) {
  const game = flight(session);
  const s = useSyncExternalStore(game.subscribe, game.snapshot);
  const [sound, setSound] = useState(true);
  const audio = useMemo(scanner, []);
  const task = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { phase, panel } = s;
  const ping: typeof audio.ping = (kind) => {
    if (sound) audio.ping(kind);
  };
  const previous = useRef(phase);
  useEffect(() => {
    if (previous.current !== phase) {
      if (phase === "hit" && sound) audio.ping("hit");
      if (phase === "miss" && sound) audio.ping("no");
      previous.current = phase;
    }
  }, [phase, sound, audio]);
  useLayoutEffect(() => {
    if (task.current) task.current.scrollTop = 0;
    if (panel) dialog.current?.showModal();
  }, [phase, panel]);
  useLayoutEffect(() => {
    game.enabled = enabled;
    const stop = () => {
      if (!game.snapshot().panel) game.panel("pause");
    };
    const hidden = () => {
      if (document.hidden) stop();
    };
    const key = (e: KeyboardEvent) => {
      if (!enabled || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      const state = game.snapshot();
      if (e.key === "Escape" || e.code === "KeyP") {
        e.preventDefault();
        game.panel(state.panel ? undefined : "pause");
      } else if (!state.panel && state.phase === "aim" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        game.aim(state.target + (e.key === "ArrowRight" ? 0.5 : -0.5));
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      game.enabled = false;
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("keydown", key);
    };
  }, [game, enabled]);
  useEffect(() => () => audio.close(), [audio]);
  const home = leave ?? (() => session.go("#academy"));
  return (
    <section className="rd-app" lang={locale} aria-label={tr("Планета Парабола")} data-phase={phase}>
      <header>
        <button onClick={home} aria-label={embedded ? tr("К мирам") : tr("Вернуться в Portal Hall")}>
          <Glyph id="back" />
        </button>
        <div className="rd-brand">
          <small>{tr("EKZA · ПЛАНЕТА")}</small>
          <strong>{tr("Парабола")}</strong>
        </div>
        <button className="rd-levels" onClick={() => game.panel("levels")} aria-label={tr("Уровни")}>
          <Glyph id="list" />
          <span>{s.index === freeFlight ? "∞" : s.index + 1 + " / 5"}</span>
          <b>★ {s.scores.reduce((a, b) => a + b, 0)}</b>
        </button>
        <button onClick={() => game.panel("book")} aria-label={tr("Лаборатория")}>
          <Glyph id="guide" />
          <span>{tr("Лаборатория")}</span>
        </button>
        <button
          className="rd-audio"
          onClick={() => setSound(!sound)}
          aria-label={sound ? tr("Выключить звук") : tr("Включить звук")}
        >
          <Glyph id={sound ? "sound" : "mute"} />
        </button>
        <button onClick={() => game.panel("pause")} aria-label={tr("Пауза")}>
          <Glyph id="pause" />
        </button>
      </header>
      <Scope game={game} s={s} />
      <aside ref={task}>
        <div className="rd-mission">
          <small>
            {s.index === freeFlight ? "∞" : "0" + (s.index + 1)}　{s.route.title}
          </small>
          <span>
            {s.route.speed ? (s.slow ? tr("¼ скорости") : number(s.route.speed) + (" " + tr("такт/с"))) : tr("Без спешки")}
          </span>
        </div>
        <div className="rd-steps" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <i
              key={i}
              data-on={
                i <=
                (["first", "sweep", "second"].includes(phase)
                  ? 0
                  : phase === "decode"
                    ? 1
                    : phase === "disc" || phase === "retune"
                      ? 2
                      : 3)
              }
            />
          ))}
        </div>
        <Task s={s} game={game} ping={ping} />
        <Instrument s={s} />
        <footer>
          <button onClick={()=>session.go("#duel")}>{tr("Башни 3D")}</button>
          <button onClick={() => session.go("#academy")}>{tr("∫ Лекторий")}</button>
          {!embedded && leave && <button onClick={() => session.go("#games")}>{tr("Все игры ↗")}</button>}
        </footer>
      </aside>
      {panel && (
        <dialog
          key={panel}
          ref={dialog}
          onCancel={(e) => {
            e.preventDefault();
            game.panel();
          }}
          aria-label={panel === "book" ? tr("Лаборатория") : panel === "pause" ? tr("Пауза") : tr("Уровни")}
        >
          <button className="rd-close" aria-label={tr("Закрыть")} onClick={() => game.panel()}>
            <Glyph id="close" />
          </button>
          {panel === "book" ? (
            <Guide state={s} />
          ) : panel === "levels" ? (
            <>
              <small>{tr("Парабола · Алгебра")}</small>
              <h2>{tr("Выбери полёт")}</h2>
              {[...routes, { title: tr("Свободный полёт") }].map((r, i) => (
                <button
                  className="rd-row"
                  key={r.title}
                  aria-pressed={i === s.index}
                  onClick={() => game.select(i)}
                >
                  <i>{i === freeFlight ? "∞" : "0" + (i + 1)}</i>
                  {r.title}
                  <Stars count={s.scores[i]} />
                </button>
              ))}
              <p>
                {tr("Одна звезда за перехват, ещё по одной за точность с первой попытки и за полёт без подсказки. В лаборатории звёзды не теряются.")}
              </p>
            </>
          ) : (
            <>
              <small>{tr("Парабола ·")} {s.route.title}</small>
              <h2>{tr("Пауза")}</h2>
              <p>
                {tr("Сними два сигнала, вычисли D и назначь встречу. Перетаскивай прицел по графику или выбери такт стрелками ← →.")}
              </p>
              <button className="rd-row" onClick={() => game.select(s.index)}>
                <Glyph id="restart" /> {tr("Начать заново")}
              </button>
              <button className="rd-row" onClick={() => game.panel("levels")}>
                <Glyph id="list" /> {tr("Выбрать уровень")}
              </button>
              <button className="rd-row" onClick={() => setSound(!sound)}>
                <Glyph id={sound ? "sound" : "mute"} />
                {sound ? tr("Выключить звук") : tr("Включить звук")}
              </button>
            </>
          )}
          <button className="rd-main" onClick={() => game.panel()}>
            {tr("Продолжить")}
          </button>
        </dialog>
      )}
    </section>
  );
}
