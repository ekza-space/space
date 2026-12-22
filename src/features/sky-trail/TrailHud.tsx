import {
  useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type PointerEvent, type ReactNode,
} from "react";
import MobileControls from "../../components/MobileControls";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { DEPTH, FINISH, GAP, LAYOUTS, START, STARTER, WIDTH, starsOn, tileAt, trailCode, type Tool } from "./model";
import { firstTip, type TrailSession } from "./session";
import { Icon, Piece } from "./TrailIcons";
import "./trail.css";

const tools: [Tool, string, string][] = [
  ["grass", "Grass", "Drag to lay grass platforms"],
  ["path", "Path", "Drag across the grid to build a path"],
  ["ice", "Ice", "Drag to build ice platforms"],
  ["pine", "Pine", "Plant a pine on any tile"],
  ["bloom", "Bloom", "Plant a blossom tree"],
  ["crystal", "Crystal", "Add a crystal cluster"],
  ["star", "Star", "Place a star for runners to collect"],
  ["raise", "Raise", "Tap to raise a tile. The third tap lowers it"],
  ["erase", "Erase", "Remove an item, then its platform"],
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
      <div ref={grid} className="trail-grid" role="group" aria-label="Build grid"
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
            aria-label={`Row ${Math.floor(i/WIDTH)+1} column ${i%WIDTH+1}, ${name}`}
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
      {close && <button className="trail-button trail-close" aria-label="Close panel" onClick={close}><Icon name="close" /></button>}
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

function SharePanel({ session, close }: { session: TrailSession; close: () => void }) {
  const [value, setValue] = useState("");
  const [notice, setNotice] = useState("");
  const link = location.origin + "/space/" + session.room + "#trail=" + trailCode(session.snapshot().board);
  const field = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Link copied");
    } catch {
      field.current?.focus();
      field.current?.select();
      setNotice("Select and copy the link above");
    }
  }
  return (
    <Sheet label="Share a trail" close={close}>
      <p>Send a playable copy. Later edits stay on this device.</p>
      <div className="trail-field">
        <input ref={field} value={link} readOnly aria-label="Trail link" onFocus={e => e.target.select()} />
        <button onClick={copy} className="trail-button primary"><Icon name="copy" /> Copy</button>
      </div>
      <h3>Play a friend’s trail</h3>
      <div className="trail-field">
        <input aria-label="Friend's trail" placeholder="Paste link or code" autoCapitalize="off" spellCheck={false} maxLength={1024}
          value={value} onChange={e => { setNotice(""); setValue(e.target.value); }} />
        <button className="trail-button" disabled={!value.trim()} onClick={() => {
          if (!session.preview(value)) setNotice("That link or code is invalid.");
          else close();
        }}>Open</button>
      </div>
      <p role="status">{notice || "Opening a trail keeps your own island safe."}</p>
    </Sheet>
  );
}

type Panel = "share" | "choose" | "copy" | "leave";
type Props = { session: TrailSession; leave: () => void; enabled: boolean };

export default function TrailHud({ session, leave, enabled }: Props) {
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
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
    else leave();
  };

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

  const share = <button aria-label="Share or open trail" title="Share or open trail"
    className="trail-button" onClick={() => setPanel("share")}><Icon name="share" /><span className="trail-word">Share</span></button>;
  const play = <button className="trail-button primary" onClick={() => session.play()}>
    <Icon name="play" />{mode === "won" ? "Run again" : "Play"}
  </button>;
  const hint = view.message || (shared ? "Preview only · Your own island is safe" :
    board === STARTER && tool === "path" ? firstTip : tools.find(item => item[0] === tool)?.[2]);
  const objective = count < stars ? (view.missing ? "Find the remaining stars" : "Collect every star") : "Reach the gold ring";
  return (
    <section aria-label="Sky Trail" className={`trail-ui ${edit ? "editing" : "running"} ${shared ? "shared" : ""}`}>
      <div className="trail-top">
        <button className="trail-button" aria-label={edit ? shared ? "My island" : "Leave Sky Trail" : "Back to build"}
          onClick={back}><Icon name={edit && !shared ? "close" : "back"} /></button>
        {edit ? <div className="trail-title">
          <h1>{shared ? "Guest trail" : "Sky Trail"}</h1>
          <small className={save === "failed" ? "warning" : ""}>{shared ? "Shared copy" :
            save === "saved" ? "Saved on device" : save === "failed" ? "Not saved · Copy link" : "Space " + session.room + " · My island"}</small>
        </div> : <div className="trail-score" role="status"><Piece tool="star"/>{count} / {stars}</div>}
        <div className="trail-flex" />
        {edit ? <>{share}{play}</> :
          <button className="trail-button" aria-label="Restart trail" onClick={() => session.play()}><Icon name="restart" /> Restart</button>}
      </div>
      <div className="trail-tip" role="status">{edit ? hint : objective}</div>
      {edit && <>
        <Grid session={session} board={board} />
        {shared ? <div className="trail-remix">
          <button className="trail-button" onClick={() => session.mine()}>My island</button>
          <button className="trail-button primary" onClick={() => setPanel("copy")}><Icon name="edit" /> Remix</button>
        </div> : <div className="trail-dock">
          <div className="trail-actions">
            <button className="trail-button" onClick={() => setPanel("choose")}><Icon name="file" /> Layout</button>
            <div className="trail-flex" />
            <button aria-label="Undo" title="Undo" className="trail-button" disabled={!canUndo} onClick={() => session.undo()}><Icon name="undo" /></button>
            <button aria-label="Redo" title="Redo" className="trail-button" disabled={!canRedo} onClick={() => session.redo()}><Icon name="redo" /></button>
          </div>
          <div className="trail-palette" role="group" aria-label="Building tools">
            {tools.map(([id, label, help]) => <button title={help} key={id} aria-pressed={tool === id}
              onClick={() => session.tool(id)}><Piece tool={id}/>{label}</button>)}
          </div>
        </div>}
      </>}
      {mobile && mode === "play" && <MobileControls controlsEnabled={enabled} />}
      {!mobile && mode === "play" && <div className="trail-help">WASD / arrows · Space to jump · Drag to turn</div>}
      {panel === "share" && <SharePanel session={session} close={close} />}
      {panel === "choose" && <Sheet label="Start a layout" wide close={close}>
        <p>Picking a layout replaces your island on this device. You can undo this step.</p>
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
      {panel === "copy" && <Sheet label="Remix this trail?" close={close}>
        <p>This will replace your island in Space {session.room} on this device. Use Undo to get it back before leaving.</p>
        <button className="trail-button primary" onClick={() => { session.replace(board); close(); }}>Replace my island</button>
      </Sheet>}
      {panel === "leave" && <Sheet label="Leave without saving?" close={close}>
        <p>Storage is unavailable. Copy a link first to keep your trail.</p>
        <div className="trail-row">{share}<button className="trail-button" onClick={leave}>Leave</button></div>
      </Sheet>}
      {mode === "won" && !panel && <Sheet label="Trail complete" close={() => session.edit()}>
        <div className="trail-win"><Piece tool="star" />{count} / {stars}<span>{(view.elapsed / 1000).toFixed(1)} s</span></div>
        <p>{shared ? "Try a remix or send this challenge to a friend." : "Your route works! Send it to a friend or try a new layout."}</p>
        <div className="trail-row">
          <button className="trail-button" onClick={() => shared ? setPanel("copy") : session.edit()}>{shared ? "Remix" : "Edit"}</button>
          {share}{play}
        </div>
        {!shared && <button className="mt-4 text-sm text-teal-200 underline underline-offset-4"
          onClick={() => setPanel("choose")}>Try another layout</button>}
      </Sheet>}
    </section>
  );
}
