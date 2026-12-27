import { Shelf, LinkButton } from "./Shelf";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { language, tr } from "../../i18n";
import MobileControls from "../../components/MobileControls";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { HubSignIn } from "../ekza/HubSignIn";
import type { Garden } from "./session";
import { selectPath } from "./forest";
import { readTree, stringifyTree, type TreeDocument } from "./kepos/document.mjs";
import example from "./kepos/example-v2.tree.json";
import "./garden.css";

function download(doc: TreeDocument) {
  const url = URL.createObjectURL(new Blob([stringifyTree(doc)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = (doc.title.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 55) || "kepos") + ".tree.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const issues = {
  import: tr("Нужен корректный файл Kepos v1 или v2 до 4 МиБ."),
  limit: tr("Дерево достигло предела. Экспортируйте его и начните новое."),
  failed: tr("Ответ не получен. Попробуйте ещё раз."),
  rejected: tr("Проверка не пройдена. Попробуйте задать учебный вопрос иначе."),
  cancelled: tr("Запрос отменён."),
};
const activity = {
  queued: tr("В очереди"),
  running: tr("Учитель обдумывает ответ…"),
  retry: tr("Передаём вопрос другому компьютеру…"),
  idle: "",
};
function Panel({ garden, load }: { garden: Garden; load: () => void }) {
  const s = useSyncExternalStore(garden.subscribe, garden.snapshot);
  const pool = garden.pool;
  const { online, progress, stats, community, turns, until, error } = useSyncExternalStore(
    pool.subscribe,
    pool.snapshot,
  );
  const p = garden.current;
  const history = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [confirm, remove] = useState(false);
  const [shelf, show] = useState<"publish" | "browse">();
  const shared = garden.publication;
  const locked = s.importing || s.waiting || !s.ready;
  const entries = p ? selectPath(p.doc, p.branch) : [];
  const latest = turns.slice(-1)[0];
  const fork = p?.doc.branches.find((b) => b.id === p.branch);
  useEffect(() => {
    remove(false);
    const area = history.current;
    if (!area) return;
    const el = Array.from(area.querySelectorAll("article")).find((n) => n.dataset.turn === s.selected);
    if (el) area.scrollTop = el.offsetTop - 5;
    else area.scrollTop = area.scrollHeight;
  }, [p?.key, p?.branch, p?.doc, s.selected]);
  if (shelf) return <Shelf garden={garden} confirm={shelf === "publish"} back={() => show(undefined)} />;
  return (
    <aside
      className="kg-panel"
      aria-label={tr("Разговор с ИИ")}
      onFocus={(e) => garden.set({ typing: e.target.matches("input,textarea,select") })}
      onBlur={() => garden.set({ typing: false })}
    >
      <header>
        <button
          disabled={s.waiting || s.importing}
          onClick={() => (shared ? garden.navigate("#garden") : show("browse"))}
        >
          {shared ? "← " + tr("Мои деревья") : tr("Общий сад") + " ↗"}
        </button>
        {!shared && p && (
          <button disabled={locked} onClick={() => show("publish")}>
            {tr("Опубликовать")}
          </button>
        )}
        <button aria-label={tr("Закрыть")} onClick={garden.close}>
          ×
        </button>
      </header>
      <div className="kg-manage">
        {shared ? (
          <>
            <h3>{p?.doc.title}</h3>
            {s.author && (
              <div>
                {s.author}
                <LinkButton id={shared} />
              </div>
            )}
          </>
        ) : (
          <>
            <select
              aria-label={tr("Мои деревья")}
              value={s.active}
              disabled={locked}
              onChange={(e) => garden.select(e.target.value)}
            >
              <option value="">{tr("Новое дерево")}</option>
              {s.plants.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.doc.title}
                </option>
              ))}
            </select>
            <div>
              <button onClick={() => garden.select("")} disabled={locked}>
                ＋ {tr("Новое")}
              </button>
              <button onClick={load} disabled={locked}>
                {tr("Импорт")}
              </button>
              {p && (
                <>
                  <button onClick={() => download(p.doc)}>{tr("Экспорт")}</button>
                  <button onClick={() => remove(!confirm)} disabled={locked}>
                    {tr("Удалить")}
                  </button>
                </>
              )}
            </div>
            {confirm && p && (
              <div>
                {tr("Удалить всё дерево?")}{" "}
                <button disabled={locked} onClick={garden.remove}>
                  {tr("Да, удалить")}
                </button>
                <button onClick={() => remove(false)}>{tr("Отмена")}</button>
              </div>
            )}
          </>
        )}
        {p && (
          <select
            aria-label={tr("Ветка")}
            value={p.branch}
            disabled={locked}
            onChange={(e) => garden.branch(e.target.value)}
          >
            <option value="root">
              {tr("Ствол")} · {p.doc.turns.length}
            </option>
            {p.doc.branches.map((b) => (
              <option value={b.id} key={b.id}>
                ↳ {b.title}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="kg-log" ref={history}>
        {shared && !p && (
          <p>{s.unavailable ? tr("Дерево недоступно или снято с публикации.") : tr("Загружаем дерево…")}</p>
        )}
        {!shared && !p && (
          <div className="kg-intro">
            <h2>{tr("С чего начнём?")}</h2>
            <p>{tr("Деревья хранятся в этом браузере. Для переноса используйте экспорт.")}</p>
            <p>{tr("Каждый ответ растит дерево. Вернитесь к любой мысли и создайте новую ветку.")}</p>
            {[tr("Как деревья обмениваются сигналами?"), tr("Что делает память частью личности?")].map(
              (q) => (
                <button
                  key={q}
                  disabled={locked}
                  onClick={() => {
                    garden.set({ draft: q });
                    input.current?.focus();
                  }}
                >
                  {q}
                </button>
              ),
            )}
            <button className="kg-sample" disabled={locked} onClick={() => garden.plant(readTree(example))}>
              {tr("Открыть пример Kepos")} · RU ↗
            </button>
          </div>
        )}
        {entries.map((t) => (
          <article key={t.id} data-turn={t.id} data-selected={t.id === s.selected}>
            <h3>{t.question}</h3>
            <p>{t.answer}</p>
            {!shared && (
              <button
                disabled={locked}
                title={tr("Можно выделить фрагмент ответа")}
                onClick={(e) => {
                  const sel = window.getSelection();
                  const quote =
                    sel?.anchorNode && e.currentTarget.previousElementSibling?.contains(sel.anchorNode)
                      ? sel.toString().trim()
                      : "";
                  garden.fork(t, quote);
                  input.current?.focus();
                }}
              >
                ⑂　{tr("Создать ветку")}
              </button>
            )}
            {!shared && latest?.eligible && latest.answer === t.answer && latest.question === t.question && (
              <button onClick={() => pool.thank(latest.id)}>{tr("Спасибо за GPU")}</button>
            )}
          </article>
        ))}
        {fork && !p?.doc.turns.some((t) => t.branch === p.branch) && <blockquote>{fork.quote}</blockquote>}
      </div>
      {shared ? (
        <div className="kg-send">
          {s.unsaved && <small>{tr("Хранилище недоступно. Экспортируйте дерево до выхода.")}</small>}
          {p && (
            <>
              <button onClick={() => download(p.doc)}>{tr("Экспорт")}</button>
              <button className="kg-main" disabled={locked} onClick={garden.copy}>
                {tr("Сохранить себе")}
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            garden.ask();
          }}
        >
          {s.unsaved && (
            <small role="alert">{tr("Хранилище недоступно. Экспортируйте дерево до выхода.")}</small>
          )}
          {s.problem && (
            <small role="alert">
              {s.problem === "failed" && error === "rate"
                ? tr("Слишком много запросов. Подождите немного.")
                : issues[s.problem]}
            </small>
          )}
          {stats?.warnings ? (
            <small>
              {tr("Предупреждения")} · {stats.warnings}
            </small>
          ) : null}
          {until > Date.now() && (
            <small>
              {tr("Пауза до")} {new Date(until).toLocaleTimeString()}
            </small>
          )}
          {!online ? (
            <small>{tr("Подключаемся к сети обучения…")}</small>
          ) : !stats?.mine ? (
            <div className="kg-auth">
              <small>{tr("Войдите для общения. Перед входом экспортируйте гостевое дерево.")}</small>
              <HubSignIn />
            </div>
          ) : (
            <>
              <textarea
                ref={input}
                disabled={locked}
                placeholder={tr("Задайте вопрос…")}
                aria-label={tr("Задайте вопрос…")}
                value={s.draft}
                maxLength={500}
                onChange={(e) => garden.set({ draft: e.target.value, problem: undefined })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    garden.ask();
                  }
                }}
              />
              <div className="kg-send">
                <label>
                  <input
                    disabled={locked}
                    type="checkbox"
                    checked={community}
                    onChange={(e) => pool.consent(e.target.checked)}
                  />{" "}
                  {tr("Разрешить GPU добровольцев")}
                </label>
                {s.waiting ? (
                  <button type="button" onClick={pool.cancel}>
                    {tr("Отмена")}
                  </button>
                ) : (
                  <button
                    className="kg-main"
                    disabled={locked || !stats.official || until > Date.now() || !s.draft.trim()}
                  >
                    {tr("Спросить")} ↗
                  </button>
                )}
              </div>
              <small>
                {community
                  ? tr("Доброволец увидит вопрос и до двух предыдущих пар. Не пишите личные данные.")
                  : tr("Узел Ekza получит вопрос и до двух предыдущих пар этой ветки.")}
              </small>
              {!stats.official && <small>{tr("Сейчас нет подходящих компьютеров.")}</small>}
            </>
          )}
          <div className="kg-status" role="status">
            {progress !== "idle" ? (
              activity[progress]
            ) : (
              <>
                <a href="#compute-guide">GPU ↗</a> Ekza {stats?.official ?? "–"} · {tr("Добровольцы")}{" "}
                {stats?.community ?? "–"} · {tr("В очереди")} {stats?.waiting ?? "–"}
              </>
            )}
          </div>
        </form>
      )}
    </aside>
  );
}

type Props = { garden: Garden; players: number; enabled: boolean; leave: () => void };
export default function Hud({ garden, players, enabled, leave }: Props) {
  const s = useSyncExternalStore(garden.subscribe, garden.snapshot);
  const file = useRef<HTMLInputElement>(null);
  const mobile = useIsMobileUi();
  const load = () => file.current?.click();
  useEffect(() => {
    if (!enabled) return;
    function key(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (e.code === "Escape" && s.open) {
        e.preventDefault();
        e.stopPropagation();
        garden.close();
        return;
      }
      if ((e.target as HTMLElement)?.closest?.("textarea,input,select,[contenteditable=true]")) return;
      if (e.code === "KeyE") s.open ? garden.close() : garden.open();
      if (e.code === "KeyV") garden.set({ thirdPerson: !s.thirdPerson });
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [enabled, s.open, s.thirdPerson, garden]);
  const tree = garden.current;
  return (
    <div className="kg" lang={language} data-open={s.open} data-mobile={mobile}>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void garden.import(f);
          e.target.value = "";
        }}
      />
      <header className="kg-top">
        <button onClick={leave} aria-label={tr("Вернуться в Portal Hall")}>
          ←　EKZA SPACE
        </button>
        <span>KEPOS</span>
        {!s.open && (
          <div>
            {players} {tr("в зале")}{" "}
            <button
              title={tr("Switch camera (V)")}
              aria-label={tr("Switch camera (V)")}
              aria-pressed={s.thirdPerson}
              onClick={() => garden.set({ thirdPerson: !s.thirdPerson })}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M2 8V3h5m10 0h5v5M2 16v5h5m10 0h5v-5" />
                <circle cx="12" cy="12" r="4" />
              </svg>
            </button>
          </div>
        )}
      </header>
      {!s.open ? (
        <>
          <footer>
            <span>
              {s.waiting
                ? tr("Учитель обдумывает ответ…")
                : tree
                  ? tr("Вопросы") +
                    " " +
                    tree.doc.turns.length +
                    " · " +
                    tr("Ветви") +
                    " " +
                    tree.doc.branches.length
                  : tr("Сад мыслей")}
            </span>
            <h1>{tree?.doc.title ?? (!s.ready ? tr("Сад мыслей") : tr("Вырастите дерево идей"))}</h1>
            <button className="kg-main" onClick={garden.open}>
              {garden.publication ? tr("Общий сад") : tree ? tr("Продолжить разговор") : tr("Разговор с ИИ")}
              　↗
            </button>
            <button
              className="kg-file"
              onClick={garden.publication ? () => garden.navigate("#garden") : load}
              disabled={!s.ready || s.importing || s.waiting}
            >
              {garden.publication ? tr("Мои деревья") : tr("Импорт")}
            </button>
          </footer>
          {mobile && enabled && <MobileControls controlsEnabled />}
        </>
      ) : (
        <Panel garden={garden} load={load} />
      )}
    </div>
  );
}
