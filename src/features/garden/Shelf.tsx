import { useEffect, useState, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import type { Garden } from "./session";
import { address, listing, publish, removePublication, type Entry } from "./publications";
import { HubSignIn } from "../ekza/HubSignIn";

export function LinkButton({ id }: { id: string }) {
  const [copied, mark] = useState(false);
  const [manual, show] = useState(false);
  return (
    <>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(address(id));
            mark(true);
          } catch {
            show(true);
          }
        }}
      >
        {copied ? tr("Скопировано") : tr("Скопировать ссылку")}
      </button>
      {manual && <input readOnly onFocus={(e) => e.target.select()} value={address(id)} />}
    </>
  );
}

export function Shelf({ garden, back, confirm }: { garden: Garden; back: () => void; confirm: boolean }) {
  const { pool } = garden;
  const [snapshot] = useState(garden.current?.doc);
  const { online, stats } = useSyncExternalStore(pool.subscribe, pool.snapshot);
  const [mine, own] = useState(false),
    [page, jump] = useState(garden.snapshot().page),
    [ask, check] = useState(confirm);
  const [search, filter] = useState("");
  const [failure, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const [news, posted] = useState(""),
    [drop, remove] = useState("");
  const [rows, display] = useState<{ list: Entry[]; more: boolean }>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    if (!online || ask) return;
    let live = true;
    display(undefined);
    fail("");
    remove("");
    listing(pool, mine, page).then(
      (r) => {
        if (live) {
          display(r);
          if (!mine) garden.showPage(page, r.list, r.more);
        }
      },
      () => {
        if (live) fail("failed");
      },
    );
    return () => {
      live = false;
    };
  }, [garden, pool, online, mine, page, ask, version]);
  async function act(id?: string) {
    fail("");
    setBusy(true);
    try {
      if (id) {
        await removePublication(pool, id);
        if (id === news) posted("");
      } else if (snapshot) {
        posted(await publish(pool, snapshot));
        own(true);
        check(false);
      }
      void garden.page(0);
      jump(0);
      refresh((v) => v + 1);
    } catch (e) {
      fail(e instanceof Error ? e.message : "failed");
    } finally {
      setBusy(false);
    }
  }
  const visible = rows?.list.filter((row) =>
    (row.title + " " + row.author).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  return (
    <aside
      className="kg-panel kg-shelf"
      onFocus={(e) => garden.set({ typing: e.target.matches("input") })}
      onBlur={() => garden.set({ typing: false })}
    >
      <header>
        <button onClick={back} disabled={busy}>
          ←　{tr("Назад")}
        </button>
        <button aria-label={tr("Закрыть")} disabled={busy} onClick={garden.close}>
          ×
        </button>
      </header>
      <div className="kg-log">
        <h2>{tr("Общий сад")}</h2>
        {failure && (
          <p role="alert">
            {failure === "limit"
              ? tr("Лимит публикаций исчерпан. Снимите одно из своих деревьев.")
              : tr("Не удалось обновить общий сад. Попробуйте ещё раз.")}
          </p>
        )}
        {!online ? (
          <p>{tr("Подключаемся к сети обучения…")}</p>
        ) : ask ? (
          <div className="kg-intro">
            <h3>{snapshot?.title}</h3>
            <p>
              {tr(
                "Будут видны ваше имя и всё дерево, включая вопросы, ответы, другие ветви и заметки. Любой сможет сохранить копию. Проверьте личные данные.",
              )}
            </p>
            <p>
              {tr(
                "Публикуется снимок. Новые вопросы останутся у вас. Снятие публикации не удалит чужие копии.",
              )}
            </p>
            {stats?.mine ? (
              <button disabled={busy} onClick={() => act()}>
                {busy ? tr("Сохраняем…") : tr("Опубликовать для всех")}
              </button>
            ) : (
              <>
                <p>{tr("Перед входом экспортируйте гостевое дерево. После входа импортируйте его снова.")}</p>
                <HubSignIn />
              </>
            )}
          </div>
        ) : (
          <>
            <div className="kg-tabs">
              <button
                disabled={busy}
                aria-pressed={!mine}
                onClick={() => {
                  own(false);
                  jump(0);
                  refresh((v) => v + 1);
                }}
              >
                {tr("Все деревья")}
              </button>
              {stats?.mine && (
                <button
                  disabled={busy}
                  aria-pressed={mine}
                  onClick={() => {
                    own(true);
                    jump(0);
                    refresh((v) => v + 1);
                  }}
                >
                  {tr("Мои публикации")}
                </button>
              )}
            </div>
            {news && <p role="status">{tr("Дерево опубликовано")}</p>}
            {rows?.list.length === 0 && <p>{tr("Здесь пока нет деревьев.")}</p>}
            {!!rows?.list.length && (
              <>
                <p>{tr("Подойдите к дереву или нажмите на его название.")}</p>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                  placeholder={tr("Название или автор на этой странице")}
                  aria-label={tr("Название или автор на этой странице")}
                />
                {!mine && (
                  <button className="kg-tour" onClick={garden.close}>
                    {tr("Гулять по аллее")} {page + 1} →
                  </button>
                )}
                {!visible?.length && <p>{tr("Ничего не найдено")}</p>}
              </>
            )}
            {visible?.map((row) => (
              <article key={row.id}>
                <button
                  className="kg-title"
                  disabled={busy}
                  onClick={() =>
                    row.id === garden.publication ? back() : garden.navigate("#garden=" + row.id)
                  }
                >
                  {row.title} ↗
                </button>
                <small>
                  {row.author}　·　{tr("Вопросы")} {row.questions}　·　{tr("Ветви")} {row.branches}
                </small>
                {!mine && (
                  <button onClick={() => garden.approachTree(row.id)}>{tr("Подойти к дереву")}</button>
                )}
                <LinkButton id={row.id} />
                {row.mine && (
                  <button disabled={busy} onClick={() => (drop === row.id ? act(row.id) : remove(row.id))}>
                    {drop === row.id ? tr("Подтвердить снятие") : tr("Снять с публикации")}
                  </button>
                )}
              </article>
            ))}
            {page > 0 && (
              <button disabled={busy} onClick={() => jump(page - 1)}>
                ← {tr("Назад")}
              </button>
            )}
            {rows?.more && (
              <button disabled={busy} onClick={() => jump(page + 1)}>
                {tr("Далее")} →
              </button>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
