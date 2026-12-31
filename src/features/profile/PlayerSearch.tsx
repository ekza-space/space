import { useContext, useState } from "react";
import { tr } from "../../i18n";
import { findPlayers, type SearchPlayer } from "../ekza/store";
import { PlayerLinks } from "./PlayerLinks";

export function PlayerSearch({ accountId, self }: { accountId: string; self: string }) {
  const open = useContext(PlayerLinks);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchPlayer[]>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <form className="pc-search" role="search" onSubmit={async e => {
      e.preventDefault();
      if (busy || !query.trim()) return;
      setBusy(true);
      setFailed(false);
      setItems(undefined);
      try {
        setItems((await findPlayers(accountId, query.trim())).items);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    }}>
      <h3>{tr("Поиск людей")}</h3>
      <div>
        <input type="search" aria-label={tr("Поиск людей")} placeholder={tr("Имя, @username или #номер")}
          value={query} maxLength={65} readOnly={busy}
          onChange={e => { setQuery(e.target.value); setItems(undefined); setFailed(false); }} />
        <button disabled={busy || !query.trim()}>{busy ? "…" : tr("Найти")}</button>
      </div>
      {failed ? <p role="alert">{tr("Поиск недоступен. Попробуйте ещё раз.")}</p> :
        !items ? <small>{tr("Видны только те, кто включил поиск в профиле.")}</small> :
        !items.length ? <p role="status">{tr("Никого не нашли. Проверьте имя или номер.")}</p> :
        <ul aria-live="polite">
          {items.map(({ displayName, handle, tag, target }) => (
            <li key={tag}>
              <div><bdi>{displayName}</bdi><div className="pc-id" dir="ltr">@{handle} · #{tag}</div></div>
              {target === self ? <small>{tr("Вы")}</small> : target && open &&
                <button type="button" onClick={() => open(target)}>{tr("В комнате")} ↗</button>}
            </li>
          ))}
        </ul>}
    </form>
  );
}
