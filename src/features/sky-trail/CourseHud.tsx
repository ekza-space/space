import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import MobileControls from "../../components/MobileControls";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { starsOn } from "./model";
import type { TrailSession } from "./session";
import { Icon, Piece } from "./TrailIcons";
import "./trail.css";

type Props = { name: string; session: TrailSession; enabled: boolean; leave: () => void };
export default function CourseHud({ name, session, enabled, leave }: Props) {
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  const mobile = useIsMobileUi();
  const store = useEngineInputStore();
  const stars = starsOn(state.board).length;
  const won = state.mode === "won";
  const done = state.collected.length === stars;
  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [store, state.attempt, won]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (enabled && e.key === "Escape") leave(); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [enabled, leave]);
  return <section aria-label={name} className="trail-ui running">
    <div className="trail-top">
      <button className="trail-button" onClick={leave} aria-label="Back to Portal Hall"><Icon name="back"/> Hall</button>
      <div className="trail-score" role="status"><Piece tool="star"/>{state.collected.length} / {stars}</div>
      <div className="trail-flex" />
      <button className="trail-button" onClick={() => session.play()} aria-label="Restart course"><Icon name="restart"/></button>
    </div>
    <div className="trail-tip" role="status">{name} · {won ? (state.elapsed / 1000).toFixed(1) + " s" :
      done ? "Reach the ring" : state.missing ? "Find the remaining stars" : "Collect every star"}</div>
    {won ? <div className="trail-remix">
      <button className="trail-button" onClick={leave}>Portal Hall</button>
      <button className="trail-button primary" onClick={() => session.play()}>Run again</button>
    </div> : mobile ? <MobileControls controlsEnabled={enabled}/> :
      <div className="trail-help">WASD / arrows · Space to jump · Drag to turn</div>}
  </section>;
}
