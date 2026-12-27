import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { locale, tr } from "../../i18n";
import type { Education, Listing, Document } from "./education";

export function Library({ pool, practice }: { pool: Education; practice: () => void }) {
  const { stats, error } = useSyncExternalStore(pool.subscribe, pool.snapshot);
  const [mine, select] = useState(false),
    [page, go] = useState(0),
    [id, open] = useState("");
  const [list, setList] = useState<Listing>(),
    [doc, setDoc] = useState<Document | null>();
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    setList(undefined);
    setDoc(undefined);
    follow.current = true;
    if (id) return pool.read(id, setDoc);
    return pool.browse(mine, page, setList);
  }, [pool, id, mine, page]);
  useEffect(() => {
    if (!box.current || !doc?.live || !follow.current) return;
    const article = box.current.querySelector("article:last-of-type");
    if (article)
      box.current.scrollTop +=
        article.getBoundingClientRect().top - box.current.getBoundingClientRect().top - 10;
  }, [doc?.replies.length, doc?.live]);
  const empty = tr("Здесь появятся первые беседы.");
  return (
    <>
      <div className="edu-filter">
        {id ? (
          <button onClick={() => open("")}>← {tr("Беседы")}</button>
        ) : (
          <>
            <button
              aria-pressed={!mine}
              onClick={() => {
                select(false);
                go(0);
              }}
            >
              {tr("Открытые")}
            </button>
            <button
              aria-pressed={mine}
              disabled={!stats?.mine}
              onClick={() => {
                select(true);
                go(0);
              }}
            >
              {tr("Мои")}
            </button>
          </>
        )}
        {doc?.mine && (
          <button
            className="edu-remove"
            onClick={() => {
              if (confirm(tr("Удалить беседу из архива для всех?"))) pool.remove(id);
            }}
          >
            {tr("Удалить")}
          </button>
        )}
      </div>
      <div
        className="teacher-history edu-library"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {error && <small role="alert">{tr("Не удалось обновить архив.")}</small>}
        {id ? (
          doc === null ? (
            <p>{tr("Беседа недоступна.")}</p>
          ) : (
            doc && (
              <>
                <small>
                  {doc.author} · {doc.public ? tr("Открытая беседа") : tr("Личная беседа")}{" "}
                  {doc.live && " · " + tr("В эфире")}
                </small>
                {doc.replies.map((r) => (
                  <article key={r.n}>
                    <strong>{r.question}</strong>
                    <small>
                      {r.official ? tr("Узел Ekza") : tr("Ответ добровольца")} · {tr("ИИ может ошибаться")}
                    </small>
                    <p>{r.answer}</p>
                  </article>
                ))}
                {doc.live && (
                  <small role="status">
                    <i className="live" /> {tr("Новые ответы появятся здесь автоматически.")}
                  </small>
                )}
              </>
            )
          )
        ) : (
          <>
            <small>
              {mine
                ? tr("Беседы хранятся 90 дней с последнего ответа.")
                : tr("Выберите беседу, чтобы читать её вместе с автором.")}
            </small>
            {list?.entries.map((item) => (
              <button className="edu-story" key={item.id} onClick={() => open(item.id)}>
                <small>
                  {item.live && (
                    <>
                      <i className="live" /> {tr("В эфире")} ·{" "}
                    </>
                  )}
                  {item.author} · {new Date(item.updated * 1000).toLocaleDateString(locale)} · {item.size}
                </small>
                <b>{item.title}</b>
                {mine && <small>{item.public ? tr("Открытая беседа") : tr("Личная беседа")}</small>}
              </button>
            ))}
            {list && !list.entries.length && <p>{empty}</p>}
            {page > 0 && <button onClick={() => go(page - 1)}>← {tr("Назад")}</button>}
            {list?.more && <button onClick={() => go(page + 1)}>{tr("Далее")} →</button>}
          </>
        )}
      </div>
      {!id && (
        <footer>
          <button className="primary edu-connect" onClick={practice}>
            {tr("Спросить ИИ")} →
          </button>
        </footer>
      )}
    </>
  );
}
