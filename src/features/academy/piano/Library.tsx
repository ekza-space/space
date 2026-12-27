import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { tr } from "../../../i18n";
import { Icon } from "../Icon";
import { type Practice } from "./practice";
import { embedded } from "../embedded";

import {
  groups,
  localItems,
  searchKey,
  clean,
  name,
  cachedItems,
  library,
  loadScore,
  type Group,
  type Item,
} from "./catalog";
export function Library({ p, close, selected }: { p: Practice; close: () => void; selected: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState(cachedItems() ?? localItems);
  const [error, setError] = useState(""),
    [loading, busy] = useState(false);
  const [query, search] = useState(""),
    [group, filter] = useState<Group>("all"),
    [limit, more] = useState(50);
  const current = p.piece.id ?? localItems[p.snapshot().piece]?.id;
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (cachedItems() || embedded || location.protocol === "file:") return;
    library()
      .then(setItems)
      .catch(() => setError(tr("Нет связи с каталогом. Доступны встроенные ноты.")));
  }, []);
  useLayoutEffect(() => {
    more(50);
    list.current?.scrollTo(0, 0);
  }, [query, group]);
  const index = useMemo(
    () =>
      items
        .map((item) => ({ item, key: searchKey(item) }))
        .sort((a, b) => Number(a.item.group === "vibe") - Number(b.item.group === "vibe")),
    [items],
  );
  const words = query.trim().split(/\s+/).map(clean);
  const results = index.filter(
    ({ item, key }) =>
      (group === "all" || (group === "here" ? item.group !== "vibe" : group === item.group)) &&
      words.every((word) => key.includes(word)),
  );
  const choose = async (item: Item) => {
    if (loading) return;
    busy(true);
    setError("");
    try {
      const piece = await loadScore(item.id);
      if (!ref.current?.open) return;
      p.choose(piece);
      selected();
    } catch {
      setError(tr("Не удалось загрузить ноты. Попробуйте ещё раз."));
      busy(false);
    }
  };
  return (
    <dialog
      className="vp-library"
      ref={ref}
      aria-label={tr("Библиотека")}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <header>
          <div>
            <small>VIBE PIANO</small>
            <h2>{tr("Библиотека")}</h2>
          </div>
          <button aria-label={tr("Закрыть")} onClick={close}>
            <Icon id="close" />
          </button>
        </header>
        <input
          type="search"
          aria-label={tr("Название, композитор или номер")}
          placeholder={tr("Название, композитор или номер")}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="vp-filter">
          {(Object.keys(groups) as Group[]).map((key) =>
            embedded && key === "here" ? null : (
              <button key={key} aria-pressed={group === key} onClick={() => filter(key)}>
                {groups[key]}
              </button>
            ),
          )}
        </div>
        <div className="vp-total" role="status">
          {error ||
            (loading
              ? tr("Загрузка…")
              : tr(
                  "Найдено {0} · в Ekza {1}",
                  results.length,
                  results.filter(({ item }) => item.group !== "vibe").length,
                ))}
        </div>
        <div className="vp-results" ref={list}>
          {results.slice(0, limit).map(({ item }) => {
            const external = item.group === "vibe";
            const label = (
              <>
                <span>
                  <strong>{name(item)}</strong>
                  <small>
                    {item.group === "scales" || item.group === "technique" || item.group === "school"
                      ? groups[item.group]
                      : item.composer}
                    {item.code ? " · " + item.code : ""}
                  </small>
                </span>
                {external ? <b>Vibe Piano ↗</b> : <Icon id={current === item.id ? "check" : "play"} />}
              </>
            );
            return external ? (
              <a
                key={item.id}
                target="_blank"
                rel="noopener noreferrer"
                href={"https://piano.wotori.io/learn?piece=" + encodeURIComponent(item.id)}
              >
                {label}
              </a>
            ) : (
              <button
                aria-pressed={current === item.id}
                key={item.id}
                disabled={loading}
                onClick={() => void choose(item)}
              >
                {label}
              </button>
            );
          })}
          {results.length > limit && (
            <button className="vp-more" onClick={() => more(limit + 50)}>
              {tr("Показать ещё")}
            </button>
          )}
        </div>
        {!embedded && (
          <small>{tr("Пьесы со стрелкой открываются в Vibe Piano. Может потребоваться вход или подписка.")}</small>
        )}
      </section>
    </dialog>
  );
}
