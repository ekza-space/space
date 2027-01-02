import { Invitation, Story } from "../nativity/Story";
import { FriendsButton } from "../friends/Friends";
import { HallAccount } from "./HallAccount";
import { LightPicker } from "./LightPicker";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { language, tr } from "../../i18n";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useExperience } from "../../experiences/ExperienceHost";
import { catalogUrl } from "../../experiences/catalog";
import { fetchCatalog } from "../../experiences/releases";
import { PortalPrompt } from "../../components/scenes/PortalPrompt";
import { gates, overhead, routes, sensors, type Gate, type HallSession } from "./navigation";
import { bookmark, invitation, invitationLimit, readServers, writeServers } from "./servers";
import { catalog, gameLink } from "../arcade/catalog";
import { GameIcon } from "../arcade/GameIcon";
import { hasArcade, gamesByGate } from "./games";
import { GameShelf } from "./GameShelf";
import "./hall.css";

type Go = (hash: string, room?: string) => void;
type Props = {
  session: HallSession; go: Go; enabled: boolean; mobile: boolean; games: boolean | "birds";
  avatarPicker: React.ReactNode; studio: boolean; openProfile?: () => void;
};

function Symbol({ name }: { name: "map" | "eye" | "back" | "go" | "gate" | "home" | "shuffle" | Gate }) {
  const paths = {
    map: "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3z M9 3v15 M15 6v15",
    eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    back: "M20 12H4m7-7-7 7 7 7",
    go: "M4 12h15m-6-6 6 6-6 6",
    gate: "M7 21a10 10 0 1 1 10 0M10 21a6 8 0 1 1 4 0",
    home: "M2 11 12 2 22 11M5 9v12h5v-7h4v7h5V9",
    shuffle: "M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c1.5 0 2.7-1 3.8-2.5M14 8.5C15.1 7 16.5 6 18 6h3m-3-3 3 3-3 3",
    Agora: "M2 9h20L12 3 2 9m2 3v7m5-7v7m6-7v7m5-7v7M2 21h20",
    Chess: "M5 21h14M6 17h12l-2-4 3-6-5 2-2-5-2 5-5-2 3 6-2 4M8 13h8",
    Omoba: "M4 15V4h11m5 5v11H9M7 17 17 7M2 19l3-3 3 3-3 3zM16 5l3-3 3 3-3 3z",
    Kids: "M12 2l3.1 6.3 7 1-5.1 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5.1-5 7-1z",
    Piano: "M2 5h20v14H2zM7 5v8h2V5m6 0v8h2V5m-9 8v6m8-6v6",
    Math: "M2 12h20M12 2v20M3 4Q12 33 21 4",
    Nightshift: "M12 2v6m0 8v6M2 12h6m8 0h6M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 12h.01",
    Isles: "M5 18C-2 5 15 7 20 3C21 18 14 22 5 18ZM3 22 15 10",
    Forest: "M12 2 5 12h3l-5 6h18l-5-6h3ZM12 18v4",
    Stellar: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 7c-4 5 12 14 17 10s-7-13-12-12",
    Relay: "M2 5h20v6H2zm0 9h20v6H2zM6 8h2m-2 9h2",
    Reef: "M3 17q4-5 8-1t10-1M3 11q4-5 8-1t10-1M3 5q4-5 8-1t10-1",

  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor"
    fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function Servers({ go, close }: { go: Go; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [input, setInput] = useState("");
  const [external, setExternal] = useState<URL>();
  const [saved, setSaved] = useState(readServers);
  const [failed, setFailed] = useState(false);
  const pin = bookmark(input, location.origin);
  const target = invitation(input, location.origin);
  const update = (entries: string[]) => {
    setFailed(!writeServers(entries));
    setSaved(entries);
  };
  const visit = (dest: ReturnType<typeof invitation>) => {
    if (!dest) return;
    if (dest.kind === "external") setExternal(dest.url);
    else { close(); go(dest.hash ?? "", dest.room); }
  };
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [external]);
  if (external) return <PortalPrompt portal={{ url: external, newTab: true }} dismiss={() => setExternal(undefined)}/>;
  return <dialog ref={ref} className="hall-servers" aria-modal="true" aria-label={tr("Join a server")} onCancel={close}>
    <button className="hall-close" aria-label={tr("Close")} onClick={close}>×</button>
    <h2>{tr("Join a server")}</h2>
    <p>{tr("Visit a friend's Ekza space or open their game in a separate browser tab.")}</p>
    {saved.length > 0 && <section aria-label={tr("My servers")}>
      <h3>{tr("On this device")}</h3>
      {saved.map(item => {
        const title = item.startsWith("https://") ? item.slice(8) : tr("Space #") + item;
        return <div key={item} className="hall-saved">
          <button onClick={() => visit(invitation(item, location.origin))}><Symbol name="gate"/> {title}</button>
          <button aria-label={(tr("Unpin") + " ") + title} onClick={() => update(saved.filter(s => s !== item))}>×</button>
        </div>;
      })}
    </section>}
    {failed && <p role="status">{tr("Storage is unavailable on this device.")}</p>}
    <form onSubmit={e => { e.preventDefault(); visit(target); }}>
      <label htmlFor="hall-address">{tr("Space number or HTTPS invitation")}</label>
      <input id="hall-address" placeholder={tr("42 or https://…")} value={input} maxLength={invitationLimit} autoComplete="off"
        autoCapitalize="off" spellCheck={false} onChange={e => setInput(e.target.value)}/>
      {input && !target && <p role="status">{tr("Enter a valid space number or HTTPS address.")}</p>}
      <button className="hall-action" disabled={!target}>
        {target?.kind === "external" ? (tr("Review") + " ") + target.url.host : target ? tr("Join Space #") + target.room : tr("Join space")}
      </button>
      {pin && !saved.includes(pin) && saved.length < 12 &&
        <button className="hall-practice" type="button" onClick={() => update([pin, ...saved])}>{tr("Pin to my servers")}</button>}
    </form>
    <button className="hall-practice" onClick={() => go("#run=garden")}>{tr("Play Bloom Garden solo")} <Symbol name="go"/></button>
  </dialog>;
}

function MapView({ session, enter, library, facility }: { facility: () => void; library: () => void; session: HallSession; enter: (id: Gate) => void }) {
  const [visit, setVisit] = useState(false);
  const { explored } = useSyncExternalStore(session.subscribe, session.snapshot);
  const [size, setSize] = useState(() => overhead(innerWidth, innerHeight));
  useLayoutEffect(() => {
    const resize = () => setSize(overhead(innerWidth, innerHeight));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return <section className="hall-map" aria-label={tr("Portal map")}>
    <button className="hall-pill hall-back" onClick={() => session.map(false)}><Symbol name="back"/> {tr("Walk")}</button>
    <div className="hall-pill hall-switch">
      <button aria-pressed={!visit} onClick={() => setVisit(false)}>{tr("Enter")}</button>
      <button aria-pressed={visit} onClick={() => setVisit(true)}>{tr("Visit gate")}</button>
      <button className="hall-library" onClick={library}>{tr("Games")}</button>
    </div>
    <svg aria-hidden="true" className="hall-guides">
      {gates.map(id => {
        const { left, top } = size.pins[id];
        const pin = size.project(sensors[id].center);
        if (Math.hypot(pin.left-left, pin.top-top) < 23) return null;
        return <g key={id} stroke="#486f89">
          <path d={`M${left} ${top}L${pin.left} ${pin.top}`} strokeDasharray="3 4"/>
          <circle cx={pin.left} cy={pin.top} r="4" fill={routes[id].tint}/>
        </g>;
      })}
    </svg>
    {gates.map(id => <button key={id} data-gate={id} className="hall-pin" title={routes[id].detail}
      data-explored={explored.includes(id)}
      aria-description={explored.includes(id) ? tr("Explored") : routes[id].detail}
      style={{ ...size.pins[id], color: routes[id].tint }}
      onClick={() => visit ? session.go(id) : enter(id)}>
      <Symbol name={id}/>{routes[id].title}
    </button>)}
    <button className="hall-pill hall-random" onClick={() => session.surprise()} aria-label={tr("Surprise me")}
      title={tr("Visit a new gate")}>
      <Symbol name="shuffle"/><span>{tr("Surprise me")}<small>{explored.length} / {gates.length} {tr("explored")}</small></span>
    </button>
    {import.meta.env.MODE === "characters" && <button className="hall-pill hall-workshop"
      aria-label={tr("Мастерская персонажей")} title={tr("Мастерская персонажей")}
      onClick={() => location.assign("/characters.html?room=workshop&lang=" + language)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="9" cy="8" r="4"/><path d="M2 20v-1a7 6 0 0114 0v1M19 5v8M15 9h8"/>
      </svg>
      <span>{tr("Мастерская")}</span><small aria-hidden="true">NPC</small>
    </button>}
    {import.meta.env.MODE !== "guest" && <button className="hall-pill hall-compute" onClick={facility} aria-label={tr("Серверная")}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 3h20v7H2zM2 14h20v7H2zM5 6.5h2M5 17.5h2M13 6.5h6M13 17.5h6"/></svg>
      <span>{tr("Серверная")}</span>
    </button>}
    <button className="hall-pill hall-home" onClick={() => session.go(null)} aria-label={tr("Return to start")}>
      <Symbol name="home"/> {tr("Start")}
    </button>
  </section>;
}

export default function HallHud({ session, go, enabled, mobile, games, avatarPicker, studio, openProfile }: Props) {
  const { map, first, near, season, story, born } = useSyncExternalStore(session.subscribe, session.snapshot);
  const store = useEngineInputStore();
  const { openStandalone } = useExperience();
  const [panel, setPanel] = useState<"servers">();
  const [game, setGame] = useState<Gate>();
  const [error, setError] = useState(false);
  const play = (id: Gate) => {
    if (id === "Math" && enabled && !game && !panel) {
      releaseMovementInput(store);
      session.discover(id);
      go("#duel");
      return;
    }
    if (!hasArcade(id)) return enter(id);
    if (!enabled || game || panel) return;
    releaseMovementInput(store);
    session.discover(id);
    go(gameLink(gamesByGate[id]));
  };
  const enter = (id: Gate) => {
    if (story || !enabled || game || panel || (games && id !== "Nightshift" && id !== "Omoba" && id !== "Kids")) return;
    releaseMovementInput(store);
    const { target } = routes[id];
    if (target.kind === "release") { setGame(id); return; }
    session.discover(id);
    if (target.kind === "scene") go(target.hash);
    if (target.kind === "servers") setPanel(target.kind);
  };
  useLayoutEffect(() => {
    session.enter = enter;
    return () => { session.enter = () => {}; };
  });
  useEffect(() => {
    if (!game) return;
    const target = routes[game].target;
    if (target.kind !== "release") return;
    const controller = new AbortController();
    const { signal } = controller;
    fetchCatalog(catalogUrl(), signal).then(({ entries }) => {
      if (signal.aborted) return;
      const entry = entries.find(e => e.listed && e.id === target.game);
      if (!entry) throw new Error(tr("Game unavailable"));
      session.discover(game);
      openStandalone(entry.releaseId, entry.id);
    }).catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [game, openStandalone, session]);
  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [map, games, panel, store, story]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (story || e.defaultPrevented || e.repeat || e.altKey || e.metaKey || e.ctrlKey || !enabled || panel ||
        (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")) return;
      if (games) { if (e.key === "Escape") go(games === "birds" ? "#games" : ""); return; }
      if (e.code === "KeyG" && !map && near) play(near);
      if (e.key === "Escape" && game) { setGame(undefined); setError(false); return; }
      if (e.key === "Escape" && map) session.map(false);
      if (e.code === "KeyM") session.map(!map);
      if (e.code === "KeyE" && !map && near) enter(near);
      if (e.code === "KeyV" && !map) session.camera();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  if (story) return <Story story={story} close={session.closeStory} />;
  if (games) return (
    <GameShelf
      birds={games === "birds"}
      play={play}
      open={go}
      nightshift={() => enter("Nightshift")}
      close={() => { session.map(false); go(""); }}
    />
  );
  const mini = near && hasArcade(near)
    ? catalog[gamesByGate[near]] : null;
  return <>
    {!map && <div className="hall-bar">
      {avatarPicker}
      {!studio && <FriendsButton hall/>}
      {enabled && <div className="hall-pill hall-tools">
        <LanguagePicker />
        <LightPicker session={session} />
        <button onClick={() => session.camera()} aria-label={first ? tr("Show avatar") : tr("First person")}
          title={tr("Switch camera (V)")} aria-pressed={first}><Symbol name="eye"/></button>
        <button className="hall-action" onClick={() => session.map(true)} aria-label={tr("Portal map")} title={tr("Portal map (M)")}>
          <Symbol name="map"/> <span>{tr("Map")}</span>
        </button>
      </div>}
      {!studio && <HallAccount openProfile={openProfile} />}
    </div>}
    {map ? <MapView session={session} enter={enter} library={() => go("#games")} facility={()=>{session.map(false);go("#compute")}}/> : enabled && <section className="hall-walk" aria-label={tr("Portal Hall")}>
      <div className="hall-pill hall-planets">
        {!studio && import.meta.env.MODE !== "guest" &&
          <button type="button" className="hall-personal" onClick={() => { releaseMovementInput(store); go("#my-space"); }}>
            <Symbol name="home"/> {tr("My Space")}
          </button>}
        <button type="button" aria-label={tr("Planet rooms")} title={tr("Planet rooms")}
          onClick={() => { releaseMovementInput(store); go("#planets"); }}>
          <Symbol name="Stellar"/> <span>{tr("Planets")}</span>
        </button>
      </div>
      {season === "christmas" && !near &&
        <Invitation born={born} open={() => session.openStory()} />}
      {!mobile && <span className="hall-pill hall-sprint"><kbd>Shift</kbd> {tr("Sprint")}</span>}
      {near && <div className="hall-pill hall-enter" data-gate={near}>
      <button className="hall-main" onClick={() => enter(near)}
        aria-label={(tr("Enter") + " ") + routes[near].title}>
        <span className="hall-emblem" style={{ color: routes[near].tint }}><Symbol name={near} /></span>
        <span>{routes[near].title}<small>{routes[near].detail}</small></span>
        <span className="hall-action">{!mobile && "E"}<Symbol name="go"/></span>
      </button>
      {near === "Math" && <button className="hall-play" aria-label={tr("Play Tower Duel")} onClick={() => play(near)}>
        <Symbol name="Math" />
        <span><small>{tr("Play")}{mobile ? "" : " · G"}</small>{tr("Towers 3D")}</span>
      </button>}
      {mini && <button className="hall-play" aria-label={tr("Play") + " "+mini.name} title={mini.description} onClick={() => play(near)}>
        <GameIcon game={mini} />
        <span><small>{tr("Play")}{mobile ? "" : " · G"}</small>{mini.name}</span>
      </button>}
      </div>}
    </section>}
    {panel === "servers" && <Servers go={go} close={() => setPanel(undefined)}/>}
    {game && <div className="hall-pill hall-wait" role="status">
      {error ? tr("Game unavailable") : tr("Opening game…")}
      <button onClick={() => { setError(false); setGame(undefined); }}>{tr("Close")}</button>
    </div>}
  </>;
}
