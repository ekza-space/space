import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useExperience } from "../../experiences/ExperienceHost";
import { catalogUrl } from "../../experiences/catalog";
import { fetchCatalog } from "../../experiences/releases";
import { PortalPrompt } from "../../components/scenes/PortalPrompt";
import { gates, overhead, routes, sensors, type Gate, type HallSession } from "./navigation";
import { bookmark, invitation, invitationLimit, readServers, writeServers } from "./servers";
import "./hall.css";

type Go = (hash: string, room?: string) => void;
type Props = { session: HallSession; go: Go; enabled: boolean; mobile: boolean };

function Symbol({ name }: { name: "map" | "eye" | "back" | "go" | "gate" | "home" }) {
  const paths = {
    map: "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3z M9 3v15 M15 6v15",
    eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    back: "M20 12H4m7-7-7 7 7 7",
    go: "M4 12h15m-6-6 6 6-6 6",
    gate: "M7 21a10 10 0 1 1 10 0M10 21a6 8 0 1 1 4 0",
    home: "M2 11 12 2 22 11M5 9v12h5v-7h4v7h5V9",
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
  return <dialog ref={ref} className="hall-servers" aria-modal="true" aria-label="Join a server" onCancel={close}>
    <button className="hall-close" aria-label="Close" onClick={close}>×</button>
    <h2>Join a server</h2>
    <p>Visit a friend's Ekza space or open their game in a separate browser tab.</p>
    {saved.length > 0 && <section aria-label="My servers">
      <h3>On this device</h3>
      {saved.map(item => {
        const title = item.startsWith("https://") ? item.slice(8) : "Space #" + item;
        return <div key={item} className="hall-saved">
          <button onClick={() => visit(invitation(item, location.origin))}><Symbol name="gate"/> {title}</button>
          <button aria-label={"Unpin " + title} onClick={() => update(saved.filter(s => s !== item))}>×</button>
        </div>;
      })}
    </section>}
    {failed && <p role="status">Storage is unavailable on this device.</p>}
    <form onSubmit={e => { e.preventDefault(); visit(target); }}>
      <label htmlFor="hall-address">Space number or HTTPS invitation</label>
      <input id="hall-address" placeholder="42 or https://…" value={input} maxLength={invitationLimit} autoComplete="off"
        autoCapitalize="off" spellCheck={false} onChange={e => setInput(e.target.value)}/>
      {input && !target && <p role="status">Enter a valid space number or HTTPS address.</p>}
      <button className="hall-action" disabled={!target}>
        {target?.kind === "external" ? "Review " + target.url.host : target ? "Join Space #" + target.room : "Join space"}
      </button>
      {pin && !saved.includes(pin) && saved.length < 12 &&
        <button className="hall-practice" type="button" onClick={() => update([pin, ...saved])}>Pin to my servers</button>}
    </form>
    <button className="hall-practice" onClick={() => go("#run=garden")}>Play Bloom Garden solo <Symbol name="go"/></button>
  </dialog>;
}

function MapView({ session, enter }: { session: HallSession; enter: (id: Gate) => void }) {
  const [visit, setVisit] = useState(false);
  const [size, setSize] = useState(() => overhead(innerWidth, innerHeight));
  useLayoutEffect(() => {
    const resize = () => setSize(overhead(innerWidth, innerHeight));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return <section className="hall-map" aria-label="Portal map">
    <button className="hall-pill hall-back" onClick={() => session.map(false)}><Symbol name="back"/> Walk</button>
    <div className="hall-pill hall-switch">
      <button aria-pressed={!visit} onClick={() => setVisit(false)}>Enter</button>
      <button aria-pressed={visit} onClick={() => setVisit(true)}>Visit gate</button>
    </div>
    {size.wide && <svg aria-hidden="true" className="hall-guides">
      {gates.map(id => {
        const { left, top } = size.project(sensors[id].center);
        const x = innerWidth / 2 + size.zoom * (sensors[id].center[2] + 7);
        return Math.abs(left - x) > 30 && <g key={id} stroke="#486f89">
          <path d={`M${left} ${top}H${x}`} strokeDasharray="3 3" strokeWidth="2" />
          <circle cx={x} cy={top} r="4" fill={routes[id].tint} strokeWidth="2"/>
        </g>;
      })}
    </svg>}
    {gates.map(id => <button key={id} data-gate={id} className="hall-pin" title={routes[id].detail}
      style={{ ...size.project(sensors[id].center), color: routes[id].tint }}
      onClick={() => visit ? session.go(id) : enter(id)}>
      <Symbol name="gate"/>{routes[id].title}
    </button>)}
    <button className="hall-pill hall-home" onClick={() => session.go(null)}><Symbol name="home"/> Return to start</button>
  </section>;
}

export default function HallHud({ session, go, enabled, mobile }: Props) {
  const { map, first, near } = useSyncExternalStore(session.subscribe, session.snapshot);
  const store = useEngineInputStore();
  const { openStandalone } = useExperience();
  const [servers, setServers] = useState(false);
  const [game, setGame] = useState<string>();
  const [error, setError] = useState(false);
  const enter = (id: Gate) => {
    if (!enabled || game || servers) return;
    releaseMovementInput(store);
    const { target } = routes[id];
    if (target.kind === "scene") go(target.hash);
    if (target.kind === "servers") setServers(true);
    if (target.kind === "release") setGame(target.game);
  };
  useLayoutEffect(() => {
    session.enter = enter;
    return () => { session.enter = () => {}; };
  });
  useEffect(() => {
    if (!game) return;
    const controller = new AbortController();
    const { signal } = controller;
    fetchCatalog(catalogUrl(), signal).then(({ entries }) => {
      if (signal.aborted) return;
      const entry = entries.find(e => e.listed && e.id === game);
      if (!entry) throw new Error("Game unavailable");
      openStandalone(entry.releaseId, entry.id);
    }).catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [game, openStandalone]);
  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [map, store]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.metaKey || e.ctrlKey || !enabled ||
        (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")) return;
      if (e.key === "Escape" && game) { setGame(undefined); setError(false); return; }
      if (e.key === "Escape" && map) session.map(false);
      if (e.code === "KeyM") session.map(!map);
      if (e.code === "KeyE" && !map && near) enter(near);
      if (e.code === "KeyV" && !map) session.camera();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return <>
    {map ? <MapView session={session} enter={enter}/> : enabled && <section className="hall-walk" aria-label="Portal Hall">
      <div className="hall-pill hall-tools">
        <button onClick={() => session.camera()} aria-label={first ? "Show avatar" : "First person"}
          title="Switch camera (V)" aria-pressed={first}><Symbol name="eye"/></button>
        <button className="hall-action" onClick={() => session.map(true)} aria-label="Portal map" title="Portal map (M)">
          <Symbol name="map"/> Map
        </button>
      </div>
      {near ? <button className="hall-pill hall-enter" data-gate={near} onClick={() => enter(near)}
        aria-label={"Enter " + routes[near].title}>
        <span className="hall-emblem" style={{ color: routes[near].tint }}><Symbol name="gate" /></span>
        <span>{routes[near].title}<small>{routes[near].detail}</small></span>
        <span className="hall-action">{!mobile && "E"}<Symbol name="go"/></span>
      </button> :
      <button className="hall-pill hall-enter" onClick={() => session.map(true)}>
        <Symbol name="map"/> Choose a portal
      </button>}
    </section>}
    {servers && <Servers go={go} close={() => setServers(false)}/>}
    {game && <div className="hall-pill hall-wait" role="status">
      {error ? "Game unavailable" : "Opening game…"}
      <button onClick={() => { setError(false); setGame(undefined); }}>Close</button>
    </div>}
  </>;
}
