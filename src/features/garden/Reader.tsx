import { useMemo, useRef, useState, useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import { Answer, selectedQuote } from "./Answer";
import type { Garden } from "./session";
import { readingCursor, type Plant } from "./forest";

export function Reader({ garden, plant, focus }: { garden: Garden; plant: Plant; focus: () => void }) {
  const s = useSyncExternalStore(garden.subscribe, garden.snapshot);
  const { turns, stats } = useSyncExternalStore(garden.pool.subscribe, garden.pool.snapshot);
  const [outline, setOutline] = useState(false);
  const [search, filter] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const latest = turns[turns.length - 1];
  const { doc, branch } = plant;
  const {
    entries,
    start,
    current,
    turn: t,
  } = useMemo(() => readingCursor(plant, s.selected), [plant, s.selected]);
  const fork = doc.branches.find((b) => b.id === branch);
  const locked = s.importing || s.waiting;
  const go = (id: string) => {
    garden.set({ selected: id, typing: false });
    setOutline(false);
  };
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = 0;
  }, [current, outline, branch, plant.key, search]);
  useEffect(() => {
    setOutline(false);
    filter("");
  }, [s.selected, branch, plant.key]);
  const turn = (delta: number) => {
    const next = entries[current + delta];
    if (next) go(next.id);
  };
  const matches = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!outline || !term) return doc.turns;
    return doc.turns.filter((t) => (t.question + " " + t.answer).toLocaleLowerCase().includes(term));
  }, [doc, outline, search]);
  return (
    <>
      <div className="kg-reader-title">
        <h2>{doc.title}</h2>
        {s.author && <small>{s.author}</small>}
      </div>
      <div className="kg-pagination">
        <button aria-pressed={outline} onClick={() => setOutline(!outline)}>
          {outline ? tr("К ответу") : tr("Оглавление")}
        </button>
        {doc.branches.length > 0 && (
          <select
            aria-label={tr("Ветка")}
            disabled={locked}
            value={branch}
            onChange={(e) => garden.branch(e.target.value)}
          >
            <option value="root">{tr("Ствол")}</option>
            {doc.branches.map((b) => (
              <option key={b.id} value={b.id}>
                ↳ {b.title}
              </option>
            ))}
          </select>
        )}
        {!outline && (
          <>
            <button aria-label={tr("Предыдущий вопрос")} disabled={!current} onClick={() => turn(-1)}>
              ←
            </button>
            <span aria-live="polite">
              {current + 1} / {entries.length}
            </span>
            <button
              aria-label={tr("Следующий вопрос")}
              disabled={current === entries.length - 1}
              onClick={() => turn(1)}
            >
              →
            </button>
          </>
        )}
      </div>
      <div className="kg-log kg-reading" ref={log}>
        {outline ? (
          <div className="kg-index">
            <input
              type="search"
              aria-label={tr("Поиск по диалогу")}
              placeholder={tr("Поиск по диалогу")}
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            {matches.length === 0 && <p>{tr("Ничего не найдено")}</p>}
            {matches.map((item) => (
              <button
                key={item.id}
                disabled={locked}
                aria-current={item.id === t.id}
                onClick={() => {
                  garden.inspect(item.id);
                  setOutline(false);
                }}
              >
                <span>{String(doc.turns.indexOf(item) + 1).padStart(2, "0")}</span>
                <div>
                  {item.branch !== "root" && (
                    <small>↳ {doc.branches.find((b) => b.id === item.branch)?.title}</small>
                  )}
                  {item.question}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <article key={t.id} data-turn={t.id}>
            {fork && (start < 0 || current === start) && <blockquote>{fork.quote}</blockquote>}
            <h3>{t.question}</h3>
            <Answer text={t.answer} />
            <div className="kg-fork">
              {!s.publication && (
                <button
                  disabled={locked}
                  title={tr("Можно выделить фрагмент ответа")}
                  onClick={() => {
                    garden.fork(t, selectedQuote(log.current?.querySelector(".kg-answer") ?? null, t.answer));
                    focus();
                  }}
                >
                  ⑂　{tr("Создать ветку")}
                </button>
              )}
              {!s.publication &&
                latest?.eligible &&
                latest.answer === t.answer &&
                latest.question === t.question && (
                  <button onClick={() => garden.pool.thank(latest.id)}>{tr("Спасибо за GPU")}</button>
                )}
              {doc.branches
                .filter((b) => b.at === t.id && b.id !== branch)
                .map((b) => (
                  <button key={b.id} disabled={locked} onClick={() => garden.branch(b.id)}>
                    ↳ {b.title}
                  </button>
                ))}
            </div>
            {entries[current + 1] && (
              <button className="kg-next" onClick={() => turn(1)}>
                {tr("Следующий вопрос")} →<br />
                {entries[current + 1].question}
              </button>
            )}
          </article>
        )}
      </div>
      {!outline && stats?.mine && !s.publication && current < entries.length - 1 && (
        <div className="kg-context">
          <small>{tr("Новый вопрос попадёт в конец ветки.")}</small>
          <button
            disabled={locked}
            onClick={() => {
              garden.fork(t, "");
              focus();
            }}
          >
            {tr("Начать отсюда")} ↳
          </button>
        </div>
      )}
    </>
  );
}
