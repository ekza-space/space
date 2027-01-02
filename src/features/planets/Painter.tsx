import { tr } from "../../i18n";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";
import { canvasPoint, drawStroke, MAX_LINES, MAX_POINTS, PALETTE, renderArt, type Stroke } from "./model";
import type { PlanetSession } from "./session";

const colors = [
  tr("Ink"),
  tr("Slate"),
  tr("Violet"),
  tr("Blue"),
  tr("Sky"),
  "Mint",
  tr("Lime"),
  tr("Sun"),
  tr("Orange"),
  tr("Rose"),
  tr("Pink"),
  "White",
];
export default function Painter({ session, time }: { session: PlanetSession; time: string }) {
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const [initial] = useState(() => ({ strokes: view.strokes, revision: view.room!.revision }));
  const [lines, setLines] = useState(initial.strokes);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(10);
  const [discard, setDiscard] = useState(false);
  const [limit, setLimit] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pen = useRef<{ id: number; line: Stroke } | undefined>(undefined);
  const count = useMemo(() => lines.reduce((n, s) => n + s.points.length, 0), [lines]);
  const changed =
    lines.length !== initial.strokes.length || lines.some((line, i) => line !== initial.strokes[i]);
  const stale = !view.room?.mine || view.room.revision !== initial.revision;
  const blocked = view.busy || discard;
  useLayoutEffect(() => {
    renderArt(canvas.current!, lines);
  }, [lines]);
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (blocked || pen.current || e.button !== 0) return;
    if (count >= MAX_POINTS || lines.length >= MAX_LINES) {
      setLimit(true);
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const point = canvasPoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    const line = { color, width, points: [point] };
    pen.current = { id: e.pointerId, line };
    drawStroke(e.currentTarget.getContext("2d")!, line);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const active = pen.current;
    if (!active || active.id !== e.pointerId) return;
    const { line } = active;
    const last = line.points[line.points.length - 1];
    const next = canvasPoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    if (Math.hypot(next[0] - last[0], next[1] - last[1]) < 1.5) return;
    if (line.points.length + count >= MAX_POINTS) {
      setLimit(true);
      return;
    }
    line.points.push(next);
    drawStroke(e.currentTarget.getContext("2d")!, { ...line, points: [last, next] });
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    if (pen.current?.id !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    const line = pen.current.line;
    pen.current = undefined;
    setLines((old) => [...old, line]);
    setRedo([]);
  }
  function undo() {
    if (!lines.length || blocked || pen.current) return;
    setRedo([...redo, lines[lines.length - 1]]);
    setLines(lines.slice(0, -1));
    setLimit(false);
  }
  function restore() {
    if (!redo.length || blocked || pen.current) return;
    setLines([...lines, redo[redo.length - 1]]);
    setRedo(redo.slice(0, -1));
  }
  function close() {
    if (view.busy) return;
    if (changed) setDiscard(!discard);
    else session.closeWall();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) restore();
        else undo();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function download() {
    const file = document.createElement("a");
    file.download = session.invite ? "ekza-my-space.png" : "ekza-planet-" + session.id + ".png";
    file.href = canvas.current!.toDataURL("image/png");
    file.click();
  }
  const message = stale
    ? tr("Rental ended or the wall changed. Save a PNG to keep this sketch.")
    : !view.connected
      ? tr("Reconnecting… Keep this sketch open.")
      : view.notice || (limit ? tr("Canvas full. Undo a stroke or save your work.") : "");
  return (
    <section role="dialog" aria-label={tr("Paint the wall")} aria-modal="true" className="pr-editor">
      <header>
        <button aria-label={tr("Close painter")} disabled={view.busy} onClick={close}>
          ×
        </button>
        <strong>
          {tr("Paint")} <small>{time}</small>
        </strong>
        <button onClick={download} title={tr("Download PNG")} aria-label={tr("Download PNG")}>
          {tr("PNG ↓")}
        </button>
        <button
          className="pr-primary"
          disabled={!view.connected || stale || !changed || blocked}
          onClick={() => {
            if (!pen.current) session.save(initial.revision, lines);
          }}
        >
          {view.busy ? tr("Saving…") : tr("Save to wall")}
        </button>
      </header>
      <div className="pr-paper">
        <canvas
          ref={canvas}
          aria-label={tr("Drawing canvas")}
          width="960"
          height="540"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
        />
      </div>
      <div className="pr-brushes">
        <small className="pr-hint">
          {session.invite
            ? tr("Visitors with your link can see your saved painting.")
            : tr("Your wall is public until the timer runs out. Download a PNG to keep a copy.")}
        </small>
        <div className="pr-colors" role="group" aria-label={tr("Ink colors")}>
          {PALETTE.map((hex, i) => (
            <button
              key={hex}
              aria-label={colors[i]}
              aria-pressed={color === i}
              style={{ background: hex }}
              onClick={() => setColor(i)}
            />
          ))}
        </div>
        <div className="pr-actions">
          <input
            type="range"
            min={2}
            max={48}
            value={width}
            aria-label={tr("Brush width")}
            onChange={(e) => setWidth(Number(e.target.value))}
          />
          <button aria-pressed={color === 11} onClick={() => setColor(11)}>
            {tr("Eraser")}
          </button>
          <button disabled={!lines.length} onClick={undo}>
            {tr("Undo")}
          </button>
          <button disabled={!redo.length} onClick={restore}>
            {tr("Redo")}
          </button>
          <button
            disabled={!lines.length}
            onClick={() => {
              if (!pen.current) {
                setRedo(lines.slice().reverse());
                setLines([]);
                setLimit(false);
              }
            }}
          >
            {tr("Clear")}
          </button>
        </div>
      </div>
      {message && (
        <div className="pr-note" role="status">
          {message}
        </div>
      )}
      {discard && (
        <div className="pr-dialog">
          <div>
            <h2>{tr("Discard this sketch?")}</h2>
            <p>{tr("The public wall will stay as it is.")}</p>
            <button onClick={() => setDiscard(false)}>{tr("Keep drawing")}</button>
            <button onClick={() => session.closeWall()}>{tr("Discard")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
