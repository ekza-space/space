import { gardenStyles } from "./themes";
import { useMemo, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import type { Garden } from "./session";
import { visibleGarden } from "./layout";

export function WalkControls({ garden, nickname }: { garden: Garden; nickname: string }) {
  const s = useSyncExternalStore(garden.subscribe, garden.snapshot);
  const { plots } = useMemo(
    () => visibleGarden(s),
    [s.active, s.plants, s.entries, s.publication, s.guestTree],
  );
  const nearby = plots.find((p) => p.key === s.nearby);
  const target = nearby?.entry?.title ?? nearby?.local?.doc.title;
  const disabled = s.waiting || s.importing;
  return (
    <>
      <div className="kg-labels">
        {plots.map(({ key, local, entry }) => {
          if (!entry && !local) return null;
          const owner =
            entry?.author ??
            (local?.imported ? tr("Личная копия") + " · " + nickname : (local?.sourceAuthor ?? nickname));
          return (
            <button
              key={key}
              type="button"
              className="kg-label"
              hidden
              disabled={disabled}
              data-public={!!entry}
              data-active={key === (s.publication ?? "home")}
              ref={(node) => {
                if (node) garden.labels.set(key, node);
                else garden.labels.delete(key);
              }}
              onClick={() => garden.enter(key)}
            >
              <strong>{entry?.title ?? local?.doc.title}</strong>
              <span>{owner}</span>
            </button>
          );
        })}
      </div>
      {!s.open && (
        <>
          <nav className="kg-tools">
            <button onClick={garden.browse} disabled={disabled}>
              {tr("Общий сад")} <span>↗</span>
            </button>
            <div role="group" aria-label={tr("Стиль сада")}>
              {gardenStyles.map(({ id, name }) => (
                <button key={id} onClick={() => garden.changeStyle(id)} aria-pressed={s.style === id}>
                  {tr(name)}
                </button>
              ))}
            </div>
          </nav>
          {s.loadFailed && (
            <div className="kg-page">
              <button disabled={s.loading} onClick={() => garden.page(s.page)}>
                {tr("Не удалось загрузить аллею")} · {tr("Снова")}
              </button>
            </div>
          )}
          {!s.loadFailed && (s.more || s.page > 0) && (
            <div className="kg-page">
              <button
                disabled={disabled || s.loading || !s.page}
                onClick={() => garden.page(s.page - 1)}
                aria-label={tr("Предыдущая аллея")}
              >
                ←
              </button>
              {tr("Аллея")} {s.page + 1}
              <button
                disabled={disabled || s.loading || !s.more}
                onClick={() => garden.page(s.page + 1)}
                aria-label={tr("Следующая аллея")}
              >
                →
              </button>
            </div>
          )}
          {target && (
            <button className="kg-near" disabled={disabled} onClick={() => garden.enter(nearby?.key)}>
              <kbd>E</kbd> {tr("Читать")} · {target}
              {nearby?.entry ? " · " + nearby.entry.author : ""}
            </button>
          )}
        </>
      )}
    </>
  );
}
