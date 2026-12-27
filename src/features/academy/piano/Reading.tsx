import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { tr } from "../../../i18n";
import { Icon } from "../Icon";
import { type Practice } from "./practice";
import { engrave, paintScore } from "./score";
import { ribbonX, paintRibbon, closestAttack } from "./ribbon";

export function Reading({ p, hide, share }: { p: Practice; hide: () => void; share?(): void }) {
  useLayoutEffect(() => {
    p.reading(true);
    return () => p.reading(false);
  }, [p]);
  const { ribbon, loop, mark, cycles } = useSyncExternalStore(p.subscribe, p.snapshot);
  const sheet = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ start: number; x: number; left: number; shift: boolean } | null>(null);
  const origin = useRef(0);
  const piece = p.piece;
  useLayoutEffect(() => {
    const canvas = sheet.current!;
    let frame = 0,
      last = -1,
      position = -1,
      bar = -1;
    let score: ReturnType<typeof engrave> | undefined;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      cancelAnimationFrame(frame);
      const { index, demo, free } = p.snapshot();
      if (piece !== p.piece) return;
      if (!ribbon) {
        if (!score || bar !== p.bar) score = engrave(piece, (bar = p.bar));
        paintScore(canvas, score, free ? -1 : piece.rows[index][0]);
        return;
      }
      const target = ribbonX(piece, reduced ? piece.rows[index][0] : p.currentTick);
      const moving =
        !demo &&
        !reduced &&
        !drag.current &&
        position >= 0 &&
        Math.abs(position - target) > 0.6 &&
        Math.abs(position - target) < 600;
      position = moving ? position + (target - position) * 0.32 : target;
      if (last !== position || !demo) {
        origin.current = paintRibbon(canvas, p, position);
        last = position;
      }
      if (moving || (demo && !reduced)) frame = requestAnimationFrame(draw);
    };
    const resize = () => {
      if (ribbon) {
        canvas.height = 460;
        canvas.width = Math.max(
          1,
          Math.round((canvas.height * canvas.clientWidth) / Math.max(1, canvas.clientHeight)),
        );
      }
      last = -1;
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const off = p.subscribe(draw);
    resize();
    return () => {
      off();
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [p, piece, ribbon]);
  const seek = (x: number) => p.seek(closestAttack(piece, p.snapshot().hand, x));
  return (
    <section className="vp-score ac-glass" aria-label={tr("Ноты")}>
      <div className="vp-controls">
        <button onClick={() => p.ribbon(true)} aria-pressed={ribbon}>
          {tr("Лента")}
        </button>
        <button onClick={() => p.ribbon(false)} aria-pressed={!ribbon}>
          {tr("Такт")}
        </button>
        <div className="vp-loop">
          <button title={tr("Начало повтора")} onClick={p.markIn} aria-pressed={mark !== undefined}>
            IN <b>{mark === undefined ? "·" : mark + 1}</b>
          </button>
          <button title={tr("Конец повтора")} onClick={p.markOut} aria-pressed={!!loop}>
            OUT <b>{loop ? loop.end + 1 : "·"}</b>
          </button>
          {loop && <span aria-live="polite">↻ {cycles}</span>}
          {mark !== undefined && (
            <button aria-label={tr("Снять повтор")} onClick={() => p.clearLoop()}>
              <Icon id="close" />
            </button>
          )}
        </div>
        {share && (
          <button aria-label={tr("Copy link")} title={tr("Copy link")} onClick={share}>
            <Icon id="link" />
          </button>
        )}
        <button aria-label={tr("Свернуть ноты")} onClick={hide}>
          <Icon id="close" />
        </button>
      </div>
      <div className="vp-paper">
        <canvas
          ref={sheet}
          className={ribbon ? "is-ribbon" : ""}
          aria-label={tr("Ноты, такт") + " " + (p.bar + 1)}
          onPointerDown={(e) => {
            if (!ribbon || e.button !== 0) return;
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            p.stop();
            drag.current = {
              start: ribbonX(piece, p.currentTick),
              x: e.clientX,
              left: origin.current,
              shift: false,
            };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            if (Math.abs(e.clientX - d.x) > 4) d.shift = true;
            if (d.shift) seek(d.start + ((d.x - e.clientX) * 230) / e.currentTarget.clientHeight);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (!d || d.shift) return;
            seek(
              d.left +
                ((e.clientX - e.currentTarget.getBoundingClientRect().left) * 230) / e.currentTarget.clientHeight,
            );
          }}
          onLostPointerCapture={() => (drag.current = null)}
        />
      </div>
    </section>
  );
}
