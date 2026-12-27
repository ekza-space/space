import { Library } from "./Library";
import { Practice } from "./Practice";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import MobileControls from "../../components/MobileControls";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import type { Classroom } from "./session";
import "@fontsource-variable/manrope";
import "./panel.css";

const lessons = {
  agora: [
    [
      tr("Всегда ли справедливо делить поровну?"),
      tr(
        "На двоих остался один кувшин воды. Один только что пил, другой весь день шёл по жаре. Поровну значит по половине. А если справедливость требует учитывать нужду, как ты разделишь воду?",
      ),
    ],
    [
      tr("Чем знание отличается от догадки?"),
      tr(
        "Ты смотришь на остановившиеся часы ровно в полдень. Они показывают двенадцать, и ты веришь им. Ты прав. Но знал ли ты время? Что могло бы обосновать твой ответ?",
      ),
    ],
    [
      tr("Можно ли выбрать несвободу?"),
      tr(
        "Ты сам отдаёшь другу телефон до утра, чтобы дочитать книгу. Теперь у тебя меньше возможностей, зато легче следовать своему решению. В какой момент ты был свободнее?",
      ),
    ],
  ],
  math: [
    [
      tr("Зачем нужен дискриминант?"),
      tr(
        "Для x² − 5x + 6 = 0 получаем D = 25 − 24 = 1. Он положителен, поэтому есть два разных действительных корня. Подставь 2 и 3. Что изменится, если заменить 6 на 7?",
      ),
    ],
    [
      tr("Что показывает производная?"),
      tr(
        "Пусть путь в метрах равен t², а время задано в секундах. С 2 до 3 секунд средняя скорость равна 5 м/с. На интервале от 2 до 2,1 она уже 4,1 м/с. К какому числу мы приближаемся, сокращая интервал?",
      ),
    ],
  ],
  piano: [
    [
      tr("Как соединить две руки?"),
      tr(
        "Считай до четырёх. На первую долю нажимай до левой рукой, а правой играй соль на каждую долю. Сначала попробуй партии отдельно. Получается ли сохранить пульс вместе?",
      ),
    ],
    [
      tr("Как почувствовать ровный ритм?"),
      tr(
        "Постукивай четыре равных удара и произноси «раз и два и три и четыре и». Теперь на каждое «и» тихо нажимай одну клавишу. Удары остались ровными?",
      ),
    ],
  ],
};
const starters = {
  agora: [tr("Что такое справедливость?"), lessons.agora[1][0], tr("Что такое свобода выбора?")],
  math: [tr("Что такое производная?"), lessons.math[0][0]],
  piano: [tr("Как считать ритм при игре на фортепиано?"), tr("Что такое аккорд?")],
};
const names = { agora: tr("Оракул"), math: tr("Учитель математики"), piano: tr("Учитель фортепиано") };
type Props = { teacher: Classroom; enabled: boolean; leave: () => void; players?: number };
export default function Panel({ teacher, enabled, leave, players }: Props) {
  const { topic } = teacher,
    agora = topic === "agora";
  const { presenter, presenting, online, busy, turns, open, example, error } = useSyncExternalStore(
    teacher.subscribe,
    teacher.snapshot,
  );
  const mobile = useIsMobileUi();
  const pool = teacher.education;
  const { stats, online: connected } = useSyncExternalStore(pool.subscribe, pool.snapshot);
  const [tab, view] = useState<"public" | "practice" | "contribute" | "archive">("public");
  useEffect(() => {
    if (!open || !connected) return;
    pool.refresh();
    const timer = setInterval(pool.refresh, 12000);
    return () => clearInterval(timer);
  }, [pool, open, connected]);
  useEffect(() => {
    if (!connected) view("public");
  }, [connected]);
  const [pairing, pair] = useState(false),
    [question, draft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const pending = useRef("");
  useEffect(() => {
    if (!enabled) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.code === "Escape" && open) teacher.open(false);
      if (
        agora &&
        e.code === "KeyE" &&
        !(e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")
      )
        teacher.open(!open);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [agora, enabled, open, teacher]);
  useEffect(() => {
    const box = log.current;
    if (!box) return;
    const articles = box.getElementsByTagName("article");
    const last = articles[articles.length - 1];
    if (busy || !last) box.scrollTop = box.scrollHeight;
    else box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top - 18;
  }, [turns, busy, open, example, enabled, tab]);
  useEffect(() => {
    if (!presenter) {
      pending.current = "";
      draft("");
    } else if (error && pending.current) {
      const text = pending.current;
      draft((value) => value || text);
      pending.current = "";
    }
  }, [error, presenter]);
  useEffect(() => {
    if (presenter || !online || !open) pair(false);
  }, [presenter, online, open]);
  useEffect(() => {
    if (!enabled) teacher.typing(false);
  }, [enabled, teacher]);
  if (!enabled || (!agora && !open)) return null;
  const close = () => teacher.open(false);
  const status =
    tab === "archive"
      ? tr("Беседы")
      : tab === "contribute"
        ? "Ekza Education"
        : tab === "practice"
          ? tr("Практика с ИИ")
          : online
            ? presenting
              ? tr("В эфире")
              : tr("Модель подключена")
            : tr("Лекция не идёт");
  const ask = () => {
    if (!question.trim() || busy) return;
    pending.current = question;
    teacher.command("ask", question);
    draft("");
  };
  return (
    <>
      {agora && (
        <>
          <button className="teacher-exit" aria-label={tr("Вернуться в Portal Hall")} onClick={leave}>
            ← Ekza Space{" "}
            <span>
              Agora　·　{players ?? 1} {tr("в зале")}
            </span>
          </button>
          {!open && (
            <>
              {mobile && <MobileControls controlsEnabled={enabled} />}
              <div className="teacher-start">
                <button onClick={() => teacher.open()}>
                  {!mobile && <kbd>E</kbd>}
                  {tr("Открыть беседу")}
                  <i className={online || !!stats?.official || !!stats?.community ? "live" : ""} />
                  {names.agora}
                </button>
                {!mobile && (
                  <small>
                    WASD　{tr("Движение")}　·　Shift　{tr("Бег")}
                  </small>
                )}
              </div>
            </>
          )}
        </>
      )}
      {open && (
        <section
          aria-label={names[topic]}
          className="teacher-panel"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key !== "Escape") e.stopPropagation();
          }}
          onFocus={(e) => teacher.typing(e.target.matches("input,textarea"))}
          onBlur={() => teacher.typing(false)}
        >
          <header>
            <div>
              <small>
                <i className={(tab === "public" ? online : connected) ? "live" : ""} />
                {status}
              </small>
              <h2>{names[topic]}</h2>
            </div>
            <button onClick={close} aria-label={tr("Закрыть")}>
              ×
            </button>
          </header>
          {connected && (
            <nav className="edu-tabs">
              <button aria-pressed={tab === "public"} onClick={() => view("public")}>
                {tr("Зал")}
              </button>
              <button aria-pressed={tab === "practice"} onClick={() => view("practice")}>
                {tr("Спросить ИИ")}
              </button>
              <button aria-pressed={tab === "contribute"} onClick={() => view("contribute")}>
                {tr("Вклад")}
              </button>
              <button aria-pressed={tab === "archive"} onClick={() => view("archive")}>
                {tr("Беседы")}
              </button>
            </nav>
          )}
          {tab === "archive" ? (
            <Library pool={pool} practice={() => view("practice")} />
          ) : tab !== "public" ? (
            <Practice key={tab} pool={pool} support={tab === "contribute"} starters={starters[topic]} />
          ) : (
            <>
              <div ref={log} className="teacher-history" role="log">
                {!online && stats && stats.official + stats.community > 0 && (
                  <button className="primary edu-connect" onClick={() => view("practice")}>
                    {tr("Начать практику с ИИ")} →
                  </button>
                )}
                {connected && (
                  <button className="edu-connect" onClick={() => view("archive")}>
                    {tr("Смотреть открытые беседы")} →
                  </button>
                )}
                {turns.length > 0 && <small>{tr("Общая беседа")}</small>}
                {[...turns, ...(example ? [example] : [])].map((turn) => (
                  <article key={turn.id}>
                    {turn === example && <small>{tr("Пример · виден только вам")}</small>}
                    <strong>{turn.question}</strong>
                    <p>{turn.answer}</p>
                  </article>
                ))}
                {busy && <p>{tr("Учитель обдумывает ответ…")}</p>}
                {!online && (
                  <p>
                    {tr(
                      "Откройте готовый пример. Для живой беседы ведущий запускает модель на своём компьютере.",
                    )}
                  </p>
                )}
                {online && !presenter && !busy && (
                  <p>
                    {presenting
                      ? tr("Вопросы задаёт ведущий. Беседу видят все в этом зале.")
                      : tr("Ждём ведущего. Беседа будет видна всем в этом зале.")}
                  </p>
                )}
                {(!online || (presenter && !turns.length && !busy)) && (
                  <div className="teacher-prompts">
                    <small>{online ? tr("Начать с вопроса") : tr("Готовые примеры")}</small>
                    {presenter
                      ? starters[topic].map((q) => (
                          <button key={q} onClick={() => draft(q)}>
                            {q}
                          </button>
                        ))
                      : lessons[topic].map(([q, a], i) => (
                          <button
                            key={q}
                            disabled={busy}
                            onClick={() => teacher.preview({ id: -i - 1, question: q, answer: a })}
                          >
                            {q}
                          </button>
                        ))}
                  </div>
                )}
              </div>
              {online && (
                <footer>
                  {presenter ? (
                    <>
                      <small>{tr("Вопрос и ответ увидят все. Не пишите личные данные.")}</small>
                      <textarea
                        rows={2}
                        placeholder={tr("Задайте вопрос по теме")}
                        maxLength={500}
                        value={question}
                        onChange={(e) => draft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            ask();
                          }
                        }}
                      />
                      <div>
                        <button onClick={() => teacher.command("release")}>{tr("Покинуть эфир")}</button>
                        <button
                          disabled={busy || !turns.length}
                          onClick={() => {
                            if (window.confirm(tr("Очистить беседу для всех?"))) teacher.command("clear");
                          }}
                        >
                          {tr("Очистить")}
                        </button>
                        <button className="primary" disabled={busy || !question.trim()} onClick={ask}>
                          {tr("Спросить")}
                        </button>
                      </div>
                    </>
                  ) : (
                    !presenting &&
                    (pairing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const input = e.currentTarget.elements.namedItem("code") as HTMLInputElement;
                          teacher.command("pair", input.value);
                          input.value = "";
                        }}
                      >
                        <input
                          name="code"
                          type="password"
                          autoComplete="off"
                          placeholder={tr("Код из терминала")}
                          required
                          maxLength={16}
                        />
                        <button className="primary">{tr("Войти")}</button>
                      </form>
                    ) : (
                      <button onClick={() => pair(true)}>{tr("Я ведущий")}</button>
                    ))
                  )}
                  {error && (
                    <p role="alert">
                      {error === "denied"
                        ? tr("Проверьте код ведущего в терминале.")
                        : tr("Ответ не получен. Проверьте модель и попробуйте ещё раз.")}
                    </p>
                  )}
                </footer>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
