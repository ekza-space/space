import { useEffect, useRef, useState } from "react";
import { getCustomAvatarUrl, setCustomAvatarUrl } from "./defaultAvatars";
import { filterHubAvatars, type HubAvatar } from "./hubCatalogue";
import { loadHubCatalogue, loadHubModel } from "./hubLibrary";

const PAGE_SIZE = 18;
const field = "min-h-[44px] min-w-0 rounded-xl border border-white/15 bg-white/5 px-3 text-base focus:border-cyan-200 focus:outline-none";

function Preview({ avatar }: { avatar: HubAvatar }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className="flex aspect-square w-full items-center justify-center bg-gradient-to-b from-slate-700/70 to-slate-900">
      {missing ? <span className="text-2xl text-cyan-100">{avatar.name[0]}</span> :
        <img className="h-full w-full object-contain" loading="lazy" decoding="async"
          src={avatar.preview} alt="" referrerPolicy="no-referrer" onError={() => setMissing(true)} />}
    </span>
  );
}

export function HubPicker({ current, onClose }: { current: string; onClose: () => void }) {
  const [items, setItems] = useState<HubAvatar[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [busy, setBusy] = useState<HubAvatar>();
  const [error, setError] = useState("");
  const transfer = useRef<AbortController | null>(null);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setFailed(false);
    void loadHubCatalogue().then(
      list => { if (active) setItems(list); },
      () => { if (active) setFailed(true); },
    );
    return () => {
      active = false;
      transfer.current?.abort();
    };
  }, [attempt]);

  const resetPage = () => {
    setLimit(PAGE_SIZE);
    setError("");
    if (grid.current) grid.current.scrollTop = 0;
  };

  const wear = async (item: HubAvatar) => {
    if (transfer.current) return;
    const controller = new AbortController();
    transfer.current = controller;
    setError("");
    setBusy(item);
    try {
      await loadHubModel(item.reference, controller.signal);
      if (controller.signal.aborted) return;
      setCustomAvatarUrl(item.reference);
      if (getCustomAvatarUrl() !== item.reference) {
        setError("Could not save your choice. Check device storage.");
        return;
      }
      onClose();
    } catch {
      if (!controller.signal.aborted) setError("Could not load " + item.name + ". Tap to retry or choose another.");
    } finally {
      transfer.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  };

  if (!items) return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-white/75">
      {failed ? <>
        <p role="alert">Ekza Hub is unavailable. You can still use a built-in avatar.</p>
        <button type="button" className="min-h-[44px] px-5 text-cyan-200 underline" onClick={() => setAttempt(n => n + 1)}>
          Retry
        </button>
      </> : <p role="status">Loading Ekza Hub…</p>}
    </div>
  );

  const collections = Array.from(new Set(items.map(item => item.collection))).sort();
  const matches = filterHubAvatars(items, query, collection);
  const selected = matches.findIndex(item => item.reference === current);
  if (selected > 0) matches.unshift(...matches.splice(selected, 1));

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 pt-3 sm:px-5">
      <div className="flex shrink-0 gap-2">
        <input type="search" value={query} placeholder="Search avatars" aria-label="Search avatars"
          className={field + " flex-1"} autoComplete="off"
          onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onChange={e => { setQuery(e.target.value); resetPage(); }} />
        <select className={field + " w-2/5 truncate sm:w-56"} aria-label="Collection" value={collection}
          onChange={e => { setCollection(e.target.value); resetPage(); }}>
          <option className="bg-slate-900" value="">All collections</option>
          {collections.map(label => <option className="bg-slate-900" key={label}>{label}</option>)}
        </select>
      </div>
      <div className="flex min-h-9 shrink-0 items-center justify-between gap-2 py-1 text-xs">
        {busy ? <span role="status" className="text-cyan-200">Loading {busy.name}…</span> :
          error ? <span role="alert" className="text-rose-200">{error}</span> : <>
            <span role="status" className="text-white/75">{matches.length} {matches.length === 1 ? "avatar" : "avatars"} · CC0</span>
            <span className="text-cyan-200">Tap to wear</span>
          </>}
      </div>
      <div ref={grid} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {!matches.length && <div className="py-6 text-center text-sm text-white/75">
          <p>No matching avatars</p>
          <button type="button" className="min-h-[44px] px-4 text-cyan-200 underline"
            onClick={() => { setQuery(""); setCollection(""); resetPage(); }}>Clear filters</button>
        </div>}
        <div className="grid grid-cols-2 gap-2 min-[350px]:grid-cols-3 sm:grid-cols-5">
          {matches.slice(0, limit).map(item => (
            <button type="button" key={item.reference} onClick={() => void wear(item)}
              disabled={Boolean(busy)} aria-pressed={item.reference === current}
              aria-label={item.name + " · " + item.collection}
              className="relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/5 text-left hover:border-cyan-200/70 aria-pressed:border-cyan-200">
              <Preview avatar={item} />
              {item.reference === current && <span className="absolute left-1 top-1 rounded-md bg-cyan-200 px-1.5 py-1 text-[10px] font-semibold text-black">Wearing</span>}
              <span className="block truncate px-2 pt-2 text-xs font-semibold">{item.name}</span>
              <span className="block truncate px-2 pb-2 text-[11px] text-white/60">{item.author}</span>
            </button>
          ))}
        </div>
        {matches.length > limit && <button type="button" onClick={() => setLimit(n => n + PAGE_SIZE)}
          className="mt-3 min-h-[44px] w-full rounded-xl border border-white/15 text-sm text-cyan-200 hover:bg-white/10">
          Show more
        </button>}
      </div>
    </div>
  );
}
