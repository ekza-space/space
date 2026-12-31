import { tr } from "../../i18n";
import { useEffect, useRef, useState } from "react";
import { ekza, useEkza } from "../ekza/store";
import { avatarKey, getCustomAvatarUrl, selectDefaultAvatar, setCustomAvatarUrl } from "./defaultAvatars";
import { hubChoice, filterHubAvatars, isHubReference, type HubAvatar } from "./hubCatalogue";
import { loadHubCatalogue } from "./hubLibrary";
import { AvatarStage } from "./AvatarStage";
import { WardrobeIcon as Icon } from "./WardrobeIcon";
import { builtins, favoritesKey, nextLookIndex, readFavorites, savedLooks, type Look } from "./wardrobe";

const pageSize = 18;
const shelves = ["Ekza Hub", "Built-in", "Saved"] as const;
type Shelf = typeof shelves[number];

function Thumbnail({ item }: { item: Look }) {
  const [missing, setMissing] = useState(false);
  return missing || !item.preview
    ? <span className="av-initial">{item.name[0]}</span>
    : <img className={item.builtinId ? "av-builtin" : undefined} src={item.preview} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        draggable={false} onError={() => setMissing(true)} />;
}

export function AvatarWardrobe({ current, onClose, signIn }: {
  current: string; onClose: () => void; signIn: () => void;
}) {
  const { account, busy } = useEkza();
  const owner = account?.account.id;
  const [hub, setHub] = useState<HubAvatar[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shelf, setShelf] = useState<Shelf>("Ekza Hub");
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [saved, setSaved] = useState(readFavorites);
  useEffect(() => { setSaved(readFavorites()); }, [owner]);
  const [selection, setSelection] = useState<Look>();
  const [ready, setReady] = useState("");
  const [notice, setNotice] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    void loadHubCatalogue().then(
      list => { if (active) setHub(list); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [attempt]);

  const equipped = isHubReference(current)
    ? hub?.find(item => item.reference === current)
    : builtins.find(item => item.reference === current);
  const look: Look = selection ?? equipped ?? builtins[0];
  const wearing = look.reference === current;
  const locked = !account && !look.builtinId;
  const favorite = saved.includes(look.reference);
  const collections = Array.from(new Set(hub?.map(item => item.collection))).sort();
  const isHub = shelf === "Ekza Hub";
  const matches: Look[] = isHub ? filterHubAvatars(hub || [], query, collection)
    : (shelf === "Saved" ? savedLooks(saved, hub || []) : builtins).filter(item =>
        [item.name, item.author, item.collection, item.keywords].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const worn = matches.findIndex(item => item.reference === current);
  if (isHub && worn > 0) matches.unshift(...matches.splice(worn, 1));
  const index = matches.findIndex(item => item.reference === look.reference);

  useEffect(() => {
    if (!pendingScroll.current) return;
    pendingScroll.current = false;
    grid.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selection]);

  function reset() {
    setLimit(pageSize);
    if (grid.current) grid.current.scrollTop = 0;
    setNotice("");
  }

  function browse(next: Shelf) {
    reset();
    setShelf(next);
    setQuery("");
    setCollection("");
  }

  function choose(item: Look) {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    if (item.reference !== look.reference) setReady("");
    setNotice("");
    setSelection(item);
  }

  function step(direction: -1 | 1 | "shuffle") {
    const next = nextLookIndex(matches.length, index, direction);
    if (next < 0) return;
    pendingScroll.current = true;
    setLimit(n => Math.max(n, next + 1));
    choose(matches[next]);
  }

  function toggleSaved() {
    const next = favorite ? saved.filter(key => key !== look.reference) : [look.reference, ...saved];
    setSaved(next);
    try {
      localStorage.setItem(avatarKey(favoritesKey), JSON.stringify(next));
      setNotice("");
    } catch {
      setNotice(tr("Favorites are available until you close this window."));
    }
  }

  function wear() {
    if (locked) return signIn();
    if (ready !== look.reference || wearing || (account && busy)) return;
    if (look.builtinId) {
      selectDefaultAvatar(look.builtinId);
      if (account) ekza.saveChoice("builtin:" + look.builtinId);
    } else {
      const choice = hubChoice(look.reference);
      if (!choice) return;
      setCustomAvatarUrl(look.reference);
      if (getCustomAvatarUrl() !== look.reference) {
        setNotice(tr("Could not save this avatar. Check device storage."));
        return;
      }
      ekza.saveChoice(choice);
    }
    onClose();
  }

  return (
    <div className="av-wardrobe" onKeyDown={event => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
      <AvatarStage look={look} ready={ready === look.reference} canStep={matches.length > (index < 0 ? 0 : 1)} step={step} onReady={setReady} />

      <section className="av-library" aria-label={tr("Avatar library")}>
        <nav aria-label={tr("Avatar source")}>
          {shelves.map(label => (
            <button key={label} type="button" aria-pressed={shelf === label}
              aria-label={tr(label)} onClick={() => browse(label)}>
              {label === "Saved" && <Icon name="saved" size={15} filled={shelf === label} />}
              {tr(label)}
              {label === "Ekza Hub" && hub && <small>{hub.length}</small>}
              {label === "Saved" && !!saved.length && <small>{saved.length}</small>}
            </button>
          ))}
        </nav>
        <div className="av-find">
          <label className="av-search">
            <Icon name="search" />
            <input type="search" value={query} placeholder={tr("Search avatars")} aria-label={tr("Search avatars")}
              autoComplete="off" enterKeyHint="search"
              onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
              onChange={event => { reset(); setQuery(event.target.value); }} />
            {(query || collection) && <small role="status">{matches.length}</small>}
          </label>
          {isHub && <label className="av-filter" data-active={Boolean(collection)}>
            <Icon name="filter" size={17} />
            <span>{collection || tr("Collection")}</span>
            <Icon name="down" size={14} />
            <select aria-label={tr("Collection")} value={collection}
              onChange={event => { reset(); setCollection(event.target.value); }}>
              <option value="">{tr("All collections")}</option>
              {collections.map(label => <option key={label}>{label}</option>)}
            </select>
          </label>}
        </div>
        <div className="av-scroll" ref={grid}>
          {shelf !== "Built-in" && !hub && (failed
            ? <div className="av-message">
                <p role="alert">{tr("Hub unavailable. Built-in avatars are still here.")}</p>
                <button type="button" onClick={() => setAttempt(n => n + 1)}>{tr("Retry")}</button>
              </div>
            : <p role="status" className="av-message">{tr("Loading Ekza Hub…")}</p>)}
          {!matches.length && (hub || shelf === "Built-in") && (
            <div className="av-message">
              {shelf === "Saved" && !saved.length ? <>
                <Icon name="saved" size={28} />
                <p>{tr("Tap the heart beside an avatar to save it here.")}</p>
                <button type="button" onClick={() => browse("Ekza Hub")}>{tr("Explore Ekza Hub")}</button>
              </> : <>
                <p>{tr("No matching avatars")}</p>
                <button type="button" onClick={() => browse(shelf)}>{tr("Clear filters")}</button>
              </>}
            </div>
          )}
          <div className="av-grid">
            {matches.slice(0, limit).map(item => (
              <button key={item.reference} type="button" onClick={() => choose(item)}
                onMouseDown={event => {
                  // Don't resize the search results between pointer down and click.
                  if (document.activeElement instanceof HTMLInputElement) event.preventDefault();
                }}
                aria-pressed={item.reference === look.reference}
                aria-label={item.name + " · " + item.collection}
                title={item.name + " · " + item.collection}>
                <Thumbnail item={item} />
                {item.reference === current && <i className="av-worn"><Icon name="check" size={14} /></i>}
                {saved.includes(item.reference) && <i className="av-heart"><Icon name="saved" size={14} filled /></i>}
                <span>{item.name}</span>
              </button>
            ))}
          </div>
          {matches.length > limit && <button className="av-more" type="button" onClick={() => setLimit(n => n + pageSize)}>
            {tr("Show more")} <Icon name="down" size={16} />
          </button>}
        </div>
      </section>

      <div className="av-details">
        <div className="av-name" aria-live="polite">
          <h3 title={look.name}>{look.name}</h3>
          <p>{look.author}<span> · {look.collection}</span></p>
        </div>
        <button className="av-save" type="button" onClick={toggleSaved} aria-label={tr("Favorite")}
          title={favorite ? tr("Remove from saved") : tr("Save avatar")} aria-pressed={favorite}>
          <Icon name="saved" size={22} filled={favorite} />
        </button>
        <button type="button" className="av-apply" disabled={wearing || (!locked && (ready !== look.reference || (!!account && busy)))}
          data-wearing={wearing} onClick={wear}>
          {wearing ? <><Icon name="check" size={18} />{tr("Wearing")}</> : locked ? tr("Sign in to wear") : tr("Wear avatar")}
        </button>
        {notice && <p className="av-notice" role="alert">{notice}</p>}
      </div>
    </div>
  );
}
