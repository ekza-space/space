import { useContext, useState, type ReactNode } from "react";
import { tr } from "../../i18n";
import { findPlayers, type SearchPlayer } from "../ekza/store";
import { PlayerLinks } from "./PlayerLinks";

type Props = {
  accountId: string;
  initial?: SearchPlayer;
  close: () => void;
  row: (player: SearchPlayer, profileLink?: ReactNode) => ReactNode;
};

export function PlayerSearch({ accountId, initial, row, close }: Props) {
  const open = useContext(PlayerLinks);
  const [query, setQuery] = useState(initial ? "@" + initial.handle : "");
  const [items, setItems] = useState<SearchPlayer[] | undefined>(initial && [initial]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return <>
    <form className="sf-search" role="search" onSubmit={async e => {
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
      <input type="search" aria-label={tr("Поиск людей")} placeholder={tr("Имя, @username или #номер")}
        autoCapitalize="none" autoComplete="off" value={query} maxLength={65} readOnly={busy}
        onChange={e => { setQuery(e.target.value); setItems(undefined); setFailed(false); }} />
      <button disabled={busy || !query.trim()}>{busy ? "…" : tr("Найти")}</button>
    </form>
    {failed ? <p role="alert">{tr("Поиск недоступен. Попробуйте ещё раз.")}</p> :
      !items ? <p className="sf-note">{tr("Видны только те, кто включил поиск в профиле.")}</p> :
      !items.length ? <p role="status">{tr("Никого не нашли. Проверьте имя или номер.")}</p> :
      <ul aria-live="polite">
        {items.map(p => row(p, p.target && open &&
          <button type="button" onClick={() => { close(); open(p.target!); }}>{tr("В комнате")} ↗</button>))}
      </ul>}
  </>;
}
