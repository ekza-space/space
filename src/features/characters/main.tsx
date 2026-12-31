import { lazy, Suspense, Component, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { language, tr } from "../../i18n";
import { post, type Receipt, type Snapshot } from "./api";
import History from "./History";
import CharacterEditor, { styles, type CharacterDraft } from "./CharacterEditor";
import { ReviewSketch, SavedSketches } from "./Sketches";
import Order, { useOrderDraft } from "./Order";
import Stage from "./Stage";
import Connect from "./Connect";
import NodeStats from "./NodeStats";
import "./studio.css";

const tabs = { design: tr("Студия"), saved: tr("Эскизы"), history: tr("История"), connect: tr("Мой GPU") };
type Tab = keyof typeof tabs;
const params = new URLSearchParams(location.search);
const initial = params.get("character");

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="empty">{tr("Предпросмотр недоступен. Проверьте WebGL и обновите страницу.")}</div>
    ) : (
      this.props.children
    );
  }
}

function App() {
  const [state, set] = useState<Snapshot>();
  const [page, setPage] = useState<Tab>(params.get("tab") === "connect" ? "connect" : "design");
  const [selected, select] = useState(initial ?? "orbit-kitten");
  const [draft, setDraft] = useState<CharacterDraft>();
  const order = useOrderDraft();
  const [active, setActive] = useState<string>();
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const requests = useRef(0);
  const running = useRef(false);
  const pending = state?.history.some((r) => r.status === "pending" && r.playerId === state.me.id);
  async function refresh() {
    const n = ++requests.current;
    try {
      const next = await post<Snapshot>("state");
      if (n === requests.current) {
        set(next);
        setOffline(false);
      }
    } catch {
      if (n === requests.current) setOffline(true);
    }
  }
  useEffect(() => {
    void refresh();
    const update = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(update, pending ? 2400 : 6500);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [pending]);

  async function run(work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setError("");
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : tr("Не удалось выполнить запрос."));
    } finally {
      await refresh();
      running.current = false;
      setBusy(false);
    }
  }
  if (!state)
    return (
      <div className="empty">
        {offline ? <button onClick={refresh}>{tr("Повторить подключение")}</button> : tr("Открываем студию…")}
      </div>
    );

  const character = state.characters.find((c) => c.id === selected) ?? state.characters[0];
  const preview = draft ?? character;
  const receipt = state.history.find((r) => r.id === active);
  const remaining = state.history.filter((r) => r.status === "ready" && r.playerId === state.me.id);
  const pieces = receipt?.props ?? [];
  function tab(next: Tab) {
    order.clearApprovals();
    setPage(next);
    const url = new URL(location.href);
    if (next === "connect") url.searchParams.set("tab", "connect");
    else url.searchParams.delete("tab");
    history.replaceState(null, "", url);
    window.scrollTo(0, 0);
    setError("");
    setCopied(false);
    setDraft(undefined);
    setActive(undefined);
  }
  function choose(id: string) {
    tab("design");
    select(id);
    order.reset();
    const url = new URL(location.href);
    url.searchParams.set("character", id);
    history.replaceState(null, "", url);
  }
  function open(r: Receipt) {
    choose(r.characterId);
    setActive(r.id);
  }
  async function share() {
    const url = new URL(location.href);
    url.searchParams.set("character", character.id);
    await navigator.clipboard.writeText(url.href);
    setCopied(true);
  }

  return (
    <main className="studio" data-page={page}>
      <header>
        <span className="wordmark">
          ekza<span>space</span>
        </span>
        <nav aria-label={tr("Студия")}>
          {(Object.keys(tabs) as Tab[]).map((id) => (
            <button key={id} disabled={busy} aria-pressed={page === id} onClick={() => tab(id)}>
              {tabs[id]}
              {id === "saved" && state.rooms.length ? " · " + state.rooms.length : ""}
            </button>
          ))}
        </nav>
        <div className="top">
          <LanguagePicker />
          <button
            className="balance"
            disabled={busy}
            onClick={() => tab("connect")}
            title={tr("Тестовые кредиты")}
          >
            <span aria-hidden>✦</span> {state.me.balance} <span>{tr("кр.")}</span>
          </button>
        </div>
      </header>
      <div className="workspace">
        {page === "connect" && state.roomsEnabled ? (
          <NodeStats />
        ) : (
          <section className="scene" aria-label={tr("Предпросмотр")}>
            <div className="plate">
              <SceneBoundary>
                <Stage avatar={preview.avatar} props={pieces} style={preview.style} />
              </SceneBoundary>
              <div className="tag">{styles[preview.style]}</div>
              {busy && (
                <div className="wait" role="status">
                  {tr("В работе")}…
                </div>
              )}
            </div>
            <div className="caption">
              <div>
                <h1>{preview.name.trim() || tr("Новый герой")}</h1>
                <small>
                  {tr("Автор")} · {draft ? state.me.name : character.author}
                </small>
              </div>
              {!draft && (
                <button className="quiet" disabled={busy} onClick={() => run(share)}>
                  {copied ? tr("Скопировано") : tr("Ссылка на героя")} <span aria-hidden>↗</span>
                </button>
              )}
            </div>
            {page === "design" && !draft && !receipt && (
              <div className="sponsor">
                <button
                  className="soft"
                  disabled={busy || (!character.sponsoredByMe && state.me.balance < 10)}
                  onClick={() =>
                    run(async () => {
                      await post(character.sponsoredByMe ? "withdraw" : "sponsor", {
                        characterId: character.id,
                      });
                    })
                  }
                >
                  {character.sponsoredByMe ? tr("Вернуть 10 кр.") : tr("Подарить запуск · 10 кр.")}
                </button>
                <small>
                  {character.sponsoredByMe
                    ? tr("Вы оплатили один запрос для другого игрока. До использования резерв можно вернуть.")
                    : tr("Другой игрок сможет запустить этого героя за ваш счёт.")}
                </small>
              </div>
            )}
            {state.roomsEnabled && (
              <div className="links">
                <a href={"/characters.html?room=workshop&lang=" + language}>
                  {tr("Мастерская персонажей")} ↗
                </a>
                <a href={"/space/1?lang=" + language}>{tr("Portal Hall")} ↗</a>
                <a href={"/space/1?lang=" + language + "#compute"}>{tr("Серверная")} ↗</a>
                <a href={"/space/1?lang=" + language + "#planets"}>{tr("Планеты")} ↗</a>
              </div>
            )}
          </section>
        )}
        <section className="panel" aria-busy={busy}>
          {offline && (
            <div className="warn" role="alert">
              {tr("Нет связи. Проверяем подключение…")}
            </div>
          )}
          {error && (
            <div className="warn" role="alert">
              {error}
            </div>
          )}
          <fieldset disabled={busy || offline}>
            {page === "history" ? (
              <History state={state} open={open} />
            ) : page === "connect" ? (
              <Connect state={state} run={run} />
            ) : page === "saved" ? (
              <SavedSketches
                rooms={state.rooms}
                remaining={remaining}
                open={open}
                design={() => tab("design")}
              />
            ) : draft ? (
              <CharacterEditor draft={draft} setDraft={setDraft} choose={choose} run={run} />
            ) : receipt ? (
              <ReviewSketch state={state} receipt={receipt} close={() => setActive(undefined)} run={run} />
            ) : (
              <Order
                state={state}
                character={character}
                order={order}
                remaining={remaining.length}
                choose={choose}
                create={() => setDraft({ name: "", personality: "", avatar: "kitten", style: "jazz" })}
                review={setActive}
                tab={tab}
                run={run}
              />
            )}
          </fieldset>
        </section>
      </div>
      <footer>
        <span>EKZA SPACE　/　{tr("Локальная студия")}</span>
        <span>{tr("Тестовые кредиты без денежной стоимости")}</span>
      </footer>
    </main>
  );
}

const workshop = new URLSearchParams(location.search).get("room") === "workshop";
const Workshop = lazy(() => import("./Workshop"));
createRoot(document.getElementById("studio")!).render(
  workshop ? (
    <Suspense fallback={<div className="empty">{tr("Открываем студию…")}</div>}>
      <Workshop boundary={SceneBoundary} />
    </Suspense>
  ) : (
    <App />
  )
);
