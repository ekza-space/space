import { tr } from "../../i18n";
import {
  useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
  type PointerEvent, type ReactNode,
} from "react";
import MobileControls from "../../components/MobileControls";
import { useLocation, useNavigate } from "react-router-dom";
import { ekza, requestSpaceTrail, useEkza } from "../ekza/store";
import { liveId, openPublished, TrailCloud } from "./cloud";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { DEPTH, FINISH, GAP, LAYOUTS, START, STARTER, WIDTH, starsOn, tileAt, trailCode, type Tool } from "./model";
import { firstTip, type TrailSession } from "./session";
import { Icon, Piece } from "./TrailIcons";
import "./trail.css";

const tools: [Tool, string, string][] = [
  ["grass", tr("Grass"), tr("Drag to lay grass platforms")],
  ["path", tr("Path"), tr("Drag across the grid to build a path")],
  ["ice", tr("Ice"), tr("Drag to build ice platforms")],
  ["pine", tr("Pine"), tr("Plant a pine on any tile")],
  ["bloom", tr("Bloom"), tr("Plant a blossom tree")],
  ["crystal", tr("Crystal"), tr("Add a crystal cluster")],
  ["star", tr("Star"), tr("Place a star for runners to collect")],
  ["raise", tr("Raise"), tr("Tap to raise a tile. The third tap lowers it")],
  ["erase", tr("Erase"), tr("Remove an item, then its platform")],
];

function Grid({ session, board }: { session: TrailSession; board: string }) {
  const box = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | undefined>(undefined);
  const [focus, setFocus] = useState(GAP);
  useLayoutEffect(() => {
    const space = box.current!, surface = grid.current!;
    const fit = () => {
      const room = space.getBoundingClientRect();
      const ratio = DEPTH * Math.sqrt(3) / 2 / WIDTH;
      const width = Math.min(room.width, room.height / ratio);
      surface.style.width = width + "px";
      surface.style.height = width * ratio + "px";
      session.grid = surface.getBoundingClientRect();
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(space);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      session.end();
    };
  }, [session]);

  function index(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / rect.width * WIDTH);
    const y = Math.floor((e.clientY - rect.top) / rect.height * DEPTH);
    return x >= 0 && x < WIDTH && y >= 0 && y < DEPTH ? x + WIDTH * y : -1;
  }
  const stop = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = undefined;
    session.end();
  };

  return (
    <div className="trail-fit" ref={box}>
      <div ref={grid} className="trail-grid" role="group" aria-label={tr("Build grid")}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0 || !session.editable) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointer.current = e.pointerId;
          session.begin(index(e));
        }}
        onPointerMove={e => { if (e.pointerId === pointer.current) session.extend(index(e)); }}
        onPointerUp={e => { if (e.pointerId === pointer.current) session.extend(index(e)); stop(e); }}
        onPointerCancel={stop} onLostPointerCapture={stop}
        onKeyDown={e => {
          const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -WIDTH, ArrowDown: WIDTH } as Record<string, number>)[e.key];
          if (!step) return;
          e.preventDefault();
          const next = focus + step;
          if (Math.abs(step) === 1 && Math.floor(next/WIDTH) !== Math.floor(focus/WIDTH)) return;
          (grid.current?.children[next] as HTMLElement | undefined)?.focus();
        }}>
        {Array.from(board, (_, i) => {
          const cell = tileAt(board, i);
          const name = i === START ? "start" : i === FINISH ? "finish" : cell
            ? [cell.surface, cell.item === "none" ? "" : cell.item, "height " + cell.height].join(" ") : "empty";
          return <button type="button" key={i} tabIndex={i === focus ? 0 : -1} disabled={!session.editable}
            aria-label={tr("Row {0} column {1}, {2}", Math.floor(i/WIDTH)+1, i%WIDTH+1, name)}
            onFocus={() => setFocus(i)}
            onClick={e => { if (!e.detail) { session.begin(i); session.end(); } }} />;
        })}
      </div>
    </div>
  );
}

function Sheet({ label, close, children, wide }: {
  label: string; close?: () => void; children: ReactNode; wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog className={wide ? "trail-sheet layouts" : "trail-sheet"} ref={dialog} aria-label={label}
      onCancel={e => { e.preventDefault(); close?.(); }}>
      {close && <button className="trail-button trail-close" aria-label={tr("Close panel")} onClick={close}><Icon name="close" /></button>}
      <h2>{label}</h2>
      {children}
    </dialog>
  );
}

function MiniMap({ board }: { board: string }) {
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${WIDTH * 10} ${DEPTH * 10}`}>
      {Array.from(board, (_, i) => {
        const tile = tileAt(board, i);
        const color = i === START ? "#74ffe2" : i === FINISH ? "#ffaa5b" :
          !tile ? "#222c50" : tile.item === "star" ? "#ffdd53" : tile.item === "bloom" ? "#ff96ba" :
          tile.item === "crystal" ? "#a384ff" : tile.surface === "ice" ? "#60d7ff" :
          tile.surface === "path" ? "#ffdfa7" : tile.item === "pine" ? "#259675" : "#89d985";
        return <rect key={i} fill={color} width={9} height={9} rx={tile?.item === "star" ? 5 : 2}
          x={i % WIDTH * 10} y={Math.floor(i / WIDTH) * 10} />;
      })}
    </svg>
  );
}

function LinkField({ link, label }: { link: string; label: string }) {
  const [notice, setNotice] = useState("");
  const field = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice(tr("Link copied"));
    } catch {
      field.current?.focus();
      field.current?.select();
      setNotice(tr("Select and copy the link above"));
    }
  }
  return (
    <>
      <div className="trail-field">
        <input ref={field} value={link} readOnly aria-label={label} onFocus={e => e.target.select()} />
        <button onClick={copy} className="trail-button primary"><Icon name="copy" /> {tr("Copy")}</button>
      </div>
      {notice && <p role="status">{notice}</p>}
    </>
  );
}

function SharePanel({ session, close, cloud }: { session: TrailSession; close: () => void; cloud?: () => void }) {
  const [value, setValue] = useState("");
  const [notice, setNotice] = useState("");
  const link = location.origin + "/space/" + session.room + "#trail=" + trailCode(session.snapshot().board);
  const mounted = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(false);
  async function open() {
    const id = liveId(value);
    setOpening(true);
    try {
      const code = id ? await openPublished(requestSpaceTrail, id) : value;
      if (!mounted.current) return;
      if (!session.preview(code)) setNotice(tr("That link or code is invalid."));
      else close();
    } catch {
      setNotice(tr("Could not open this link. Check the connection or ask for a new link."));
    } finally { setOpening(false); }
  }
  return (
    <Sheet label={tr("Share a trail")} close={close}>
      <p>{tr("Send a playable copy. Later edits won’t change it.")}</p>
      <LinkField label={tr("Trail link")} link={link} />
      {cloud && <button className="trail-text-action" onClick={cloud}>{tr("Manage a permanent link")}</button>}
      <h3>{tr("Play a friend’s trail")}</h3>
      <div className="trail-field" ref={mounted}>
        <input aria-label={tr("Friend's trail")} placeholder={tr("Paste link or code")} autoCapitalize="off" spellCheck={false} maxLength={1024}
          value={value} onChange={e => { setNotice(""); setValue(e.target.value); }} />
        <button className="trail-button" disabled={opening || !value.trim()} onClick={open}>{opening ? tr("Opening…") : tr("Open")}</button>
      </div>
      <p role="status">{notice || tr("Opening a trail keeps your own island safe.")}</p>
    </Sheet>
  );
}

function MyIslands({ cloud, close }: { cloud: TrailCloud; close: () => void }) {
  const { account, connected, pairing, busy, error } = useEkza();
  const info = useSyncExternalStore(cloud.subscribe, cloud.snapshot);
  const [confirm, setConfirm] = useState<"device" | "cloud" | "publish" | "unpublish">();
  const navigate = useNavigate();
  const { session, remote } = cloud;
  const other = info.items.filter(i => i.room !== Number(session.room));
  const ready = info.phase === "ready";
  const conflict = info.phase === "conflict";
  const link = remote?.shareId && location.origin + "/space/" + session.room + "#trail=live-" + remote.shareId;
  const current = remote?.publishedCode === remote?.code;
  const choose = (source: "device" | "cloud") => {
    if (remote && remote.code !== trailCode(session.draft)) setConfirm(source);
    else cloud.choose(source);
  };
  if (!account) return (
    <Sheet label={tr("My islands")} close={close}>
      <p>{tr("Sign in to save an island in each space and keep building on another device. Your local island stays here until you choose to sync it.")}</p>
      {pairing ? <>
        <div className="trail-pair">{pairing.userCode}</div>
        <p>{tr("Confirm this code in Ekza and return here.")}</p>
        <a className="trail-button primary" href={pairing.verificationUrl} target="_blank" rel="noopener noreferrer">{tr("Open Ekza")}</a>
      </> : <button className="trail-button primary" disabled={!connected || busy} onClick={() => void ekza.connect()}>
        <Icon name="cloud" />{!connected ? tr("Connecting…") : busy ? tr("Please wait…") : tr("Connect Ekza")}
      </button>}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  );
  if (confirm && (ready || conflict)) return (
    <Sheet label={confirm === "device" ? tr("Replace cloud save?") : confirm === "cloud" ? tr("Open cloud save?") :
      confirm === "publish" ? (link ? tr("Update the link?") : tr("Publish this island?")) : tr("Turn off sharing?")}
      close={() => setConfirm(undefined)}>
      <p>{confirm === "device" ? tr("This version will replace the cloud draft. A published island won’t change.") :
        confirm === "cloud" ? (info.linked ? tr("Use the cloud version and discard unsynced edits on this device. Copy a link first to keep them.") :
          tr("Your device-only island will stay here when you sign out.")) :
        confirm === "publish" ? tr("Anyone with the link can play and remix this version. Future edits stay private until you publish again.") :
          tr("This link will stop working. Copies already saved by friends will still work.")}</p>
      <div className="trail-row">
        <button className="trail-button" onClick={() => setConfirm(undefined)}>{tr("Cancel")}</button>
        <button className="trail-button primary" onClick={() => {
          if (confirm === "cloud" || confirm === "device") cloud.choose(confirm);
          else void cloud.flush(confirm);
          setConfirm(undefined);
        }}>{confirm === "device" ? tr("Replace save") : confirm === "cloud" ? tr("Use cloud") :
          confirm === "publish" ? tr("Publish") : tr("Disable link")}</button>
      </div>
    </Sheet>
  );
  return (
    <Sheet label={tr("My islands")} close={close}>
      <div className="trail-profile"><Icon name="cloud" />{account.account.displayName || account.account.username} {tr("· Space")} {session.room}</div>
      <div className="trail-compare">
        <div><MiniMap board={session.draft} />{tr("This device")}</div>
        {remote && <div><MiniMap board={remote.code.slice(5)} />{tr("Cloud · v")}{remote.revision}</div>}
      </div>
      {conflict && <p role="alert">{tr("Another device changed this island. Choose which version to keep.")}</p>}
      {ready && !info.linked && <p>{remote ?
        tr("You have a different local island. Choose which one to use.") :
        tr("Save this island privately to your account. Future edits will sync automatically.")}</p>}
      {(ready && !info.linked || conflict) && <div className="trail-row">
        {remote && <button className="trail-button primary" onClick={() => choose("cloud")}>{tr("Open cloud")}</button>}
        <button className={remote ? "trail-button" : "trail-button primary"} onClick={() => choose("device")}>
          {remote ? tr("Use device") : tr("Save to account")}
        </button>
      </div>}
      {ready && info.linked && <>
        <p role="status">{link ? (current ? tr("The shared link is up to date.") :
          tr("New edits are private. Publish again to update the link.")) :
          tr("Synced to your account. Only you can see this draft.")}</p>
        {link && <LinkField label={tr("Published island link")} link={link} />}
        <div className="trail-row mt-3">
          {(!link || !current) && <button className="trail-button primary" onClick={() => setConfirm("publish")}>
            <Icon name="share" />{link ? tr("Update link") : tr("Publish island")}
          </button>}
          {link && <button className="trail-button" onClick={() => setConfirm("unpublish")}>{tr("Disable link")}</button>}
        </div>
      </>}
      {!ready && !conflict && <p role="status">{info.error || (info.phase === "offline" ? tr("Offline. Waiting for a connection.") :
        info.phase === "loading" ? tr("Checking your saves…") : tr("Saving…"))}</p>}
      {(ready || info.phase === "error") && <button className="trail-text-action" onClick={() => void cloud.refresh()}>
        <Icon name="restart" /> {tr("Refresh saves")}
      </button>}
      {other.length > 0 && <><h3>{tr("Other spaces")}</h3>
        <div className="trail-layouts">{other.map(item => (
          <button key={item.room} disabled={!ready} onClick={() => {
            navigate("/space/" + item.room + "#build");
          }}>
            <MiniMap board={item.code.slice(5)} />{tr("Space")} {item.room}
            <small>{item.shareId ? tr("Shared link") : tr("Private")}</small>
          </button>
        ))}</div>
      </>}
    </Sheet>
  );
}

function cloudStatus(phase: ReturnType<TrailCloud["snapshot"]>["phase"]) {
  return { loading: tr("Checking…"), pending: tr("Saving…"), saving: tr("Saving…"), ready: tr("Cloud saved"),
    offline: tr("Offline"), error: tr("Retry sync"), conflict: tr("Choose version"), device: tr("On device") }[phase];
}

type Panel = "share" | "choose" | "copy" | "leave" | "cloud";
type Props = { session: TrailSession; leave: () => void; enabled: boolean };

export default function TrailHud({ session, leave, enabled }: Props) {
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const { account, connected } = useEkza();
  const accountId = account?.account.id;
  const cloud = useMemo(() => new TrailCloud(session, requestSpaceTrail), [session]);
  const sync = useSyncExternalStore(cloud.subscribe, cloud.snapshot);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const live = hash.startsWith("#trail=live-");
  const [linkError, setLinkError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { mode, shared, board, canUndo, canRedo, tool, save } = view;
  const edit = mode === "edit";
  const mobile = useIsMobileUi();
  const [panel, setPanel] = useState<Panel>();
  const store = useEngineInputStore();
  const stars = starsOn(board).length;
  const count = view.collected.length;
  const close = () => setPanel(undefined);
  const back = () => {
    if (mode !== "edit") session.edit();
    else if (shared) session.mine();
    else if (save === "failed" && board !== STARTER) setPanel("leave");
    else { void cloud.flush(); leave(); }
  };

  useLayoutEffect(() => cloud.connect(accountId, connected), [cloud, accountId, connected]);
  useEffect(() => {
    const hide = () => { session.end(); void cloud.flush(); };
    const visible = () => { if (!document.hidden) void cloud.refresh(); else hide(); };
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visible);
      cloud.stop();
    };
  }, [cloud, session]);
  const dismissLink = () => navigate({ pathname, search, hash: "#build" }, { replace: true });
  useEffect(() => {
    if (!live || !connected) return;
    let current = true;
    setLinkError("");
    const id = liveId(hash);
    if (!id) { setLinkError(tr("Invalid link.")); return; }
    void openPublished(requestSpaceTrail, id).then(code => {
      if (!current) return;
      session.preview(code);
      navigate({ pathname, search, hash: "#build" }, { replace: true });
    }).catch(error => {
      if (current) setLinkError(error?.status === 404 ? tr("This link has been disabled.") : tr("Could not open this island. Try again."));
    });
    return () => { current = false; };
  }, [hash, live, connected, session, pathname, search, navigate, attempt]);

  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [store, mode, view.attempt, panel]);
  useEffect(() => {
    const hotkeys = (e: KeyboardEvent) => {
      if (panel || e.defaultPrevented || !enabled) return;
      if (e.key === "Escape") back();
      if (session.editable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) session.redo(); else session.undo();
      }
    };
    window.addEventListener("keydown", hotkeys);
    window.addEventListener("pagehide", session.end);
    window.addEventListener("blur", session.end);
    return () => {
      window.removeEventListener("keydown", hotkeys);
      window.removeEventListener("pagehide", session.end);
      window.removeEventListener("blur", session.end);
    };
  });

  const share = <button aria-label={tr("Share or open trail")} title={tr("Share or open trail")}
    className="trail-button" onClick={() => setPanel("share")}><Icon name="share" /><span className="trail-word">{tr("Share")}</span></button>;
  const play = <button className="trail-button primary" onClick={() => session.play()}>
    <Icon name="play" />{mode === "won" ? tr("Run again") : tr("Play")}
  </button>;
  const hint = view.message || (shared ? tr("Preview only · Your own island is safe") :
    board === STARTER && tool === "path" ? firstTip : tools.find(item => item[0] === tool)?.[2]);
  const objective = count < stars ? (view.missing ? tr("Find the remaining stars") : tr("Collect every star")) : tr("Reach the gold ring");
  return (
    <section aria-label={tr("Sky Trail")} className={`trail-ui ${edit ? "editing" : "running"} ${shared ? "shared" : ""}`}>
      <div className="trail-top">
        <button className="trail-button" aria-label={edit ? shared ? tr("My island") : tr("Leave Sky Trail") : tr("Back to build")}
          onClick={back}><Icon name={edit && !shared ? "close" : "back"} /></button>
        {edit ? shared ? <div className="trail-title"><h1>{tr("Guest trail")}</h1><small>{tr("Shared copy")}</small></div> :
          <button aria-label={tr("My islands")} className="trail-title trail-cloud" title={tr("My islands")} onClick={() => setPanel("cloud")}>
            <Icon name="cloud" />
            <span>{tr("My islands")}<small className={save === "failed" || sync.phase === "conflict" || sync.phase === "error" ? "warning" : ""}>
              {save === "failed" ? tr("No local copy") : sync.linked ? cloudStatus(sync.phase) :
                sync.phase === "ready" && cloud.remote ? tr("Open cloud") : save === "saved" ? tr("Saved on device") : tr("Sky Trail")}
            </small></span>
          </button> : <div className="trail-score" role="status"><Piece tool="star"/>{count} / {stars}</div>}
        <div className="trail-flex" />
        {edit ? <>{share}{play}</> :
          <button className="trail-button" aria-label={tr("Restart trail")} onClick={() => session.play()}><Icon name="restart" /> {tr("Restart")}</button>}
      </div>
      <div className="trail-tip" role="status">{edit ? hint : objective}</div>
      {edit && <>
        <Grid session={session} board={board} />
        {shared ? <div className="trail-remix">
          <button className="trail-button" onClick={() => session.mine()}>{tr("My island")}</button>
          <button className="trail-button primary" onClick={() => setPanel("copy")}><Icon name="edit" /> {tr("Remix")}</button>
        </div> : <div className="trail-dock">
          <div className="trail-actions">
            <button className="trail-button" onClick={() => setPanel("choose")}><Icon name="file" /> {tr("Layout")}</button>
            <div className="trail-flex" />
            <button aria-label={tr("Undo")} title={tr("Undo")} className="trail-button" disabled={!canUndo} onClick={() => session.undo()}><Icon name="undo" /></button>
            <button aria-label={tr("Redo")} title={tr("Redo")} className="trail-button" disabled={!canRedo} onClick={() => session.redo()}><Icon name="redo" /></button>
          </div>
          <div className="trail-palette" role="group" aria-label={tr("Building tools")}>
            {tools.map(([id, label, help]) => <button title={help} key={id} aria-pressed={tool === id}
              onClick={() => session.tool(id)}><Piece tool={id}/>{label}</button>)}
          </div>
        </div>}
      </>}
      {mobile && mode === "play" && <MobileControls controlsEnabled={enabled} />}
      {!mobile && mode === "play" && <div className="trail-help">{tr("WASD / arrows · Space to jump · Drag to turn")}</div>}
      {live && <Sheet label={tr("Shared island")} close={dismissLink}>
        <p role="status">{linkError || (connected ? tr("Opening island…") : tr("Waiting for Space to connect…"))}</p>
        {linkError && <button className="trail-button" onClick={() => setAttempt(attempt + 1)}>{tr("Retry")}</button>}
        <button className="trail-button primary" onClick={dismissLink}>{tr("My island")}</button>
      </Sheet>}
      {/* A refresh can replace the preview while a confirmation is open.
          Always require a fresh decision for the newly loaded revision. */}
      {panel === "cloud" && <MyIslands key={accountId + "/" + (cloud.remote?.revision ?? 0)} cloud={cloud} close={close} />}
      {panel === "share" && <SharePanel session={session} close={close}
        cloud={!shared && edit ? () => setPanel("cloud") : undefined} />}
      {panel === "choose" && <Sheet label={tr("Start a layout")} wide close={close}>
        <p>{sync.linked ? tr("Picking a layout replaces your account draft. Your published version stays the same.") :
          tr("Picking a layout replaces your island on this device.")} {tr("You can undo this step.")}</p>
        <div className="trail-layouts">
          {LAYOUTS.map(layout => <button key={layout.name} aria-label={layout.name} onClick={() => {
            session.replace(layout.board);
            session.tool("path");
            close();
          }}>
            <MiniMap board={layout.board} />
            {layout.name}<small>{layout.hint}</small>
          </button>)}
        </div>
      </Sheet>}
      {panel === "copy" && <Sheet label={tr("Remix this trail?")} close={close}>
        <p>{tr("This will replace")} {sync.linked ? tr("your account draft") : tr("your local island")} {tr("in Space")} {session.room}{tr(". Use Undo to get it back before leaving.")}</p>
        <button className="trail-button primary" onClick={() => { session.replace(board); close(); }}>{tr("Replace my island")}</button>
      </Sheet>}
      {panel === "leave" && <Sheet label={tr("Leave without saving?")} close={close}>
        <p>{tr("Storage is unavailable. Copy a link first to keep your trail.")}</p>
        <div className="trail-row">{share}<button className="trail-button" onClick={leave}>{tr("Leave")}</button></div>
      </Sheet>}
      {mode === "won" && !panel && <Sheet label={tr("Trail complete")} close={() => session.edit()}>
        <div className="trail-win"><Piece tool="star" />{count} / {stars}<span>{(view.elapsed / 1000).toFixed(1)} {tr("s")}</span></div>
        <p>{shared ? tr("Try a remix or send this challenge to a friend.") : tr("Your route works! Send it to a friend or try a new layout.")}</p>
        <div className="trail-row">
          <button className="trail-button" onClick={() => shared ? setPanel("copy") : session.edit()}>{shared ? tr("Remix") : tr("Edit")}</button>
          {share}{play}
        </div>
        {!shared && <button className="mt-4 text-sm text-teal-200 underline underline-offset-4"
          onClick={() => setPanel("choose")}>{tr("Try another layout")}</button>}
      </Sheet>}
    </section>
  );
}
