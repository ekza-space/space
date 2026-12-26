import { tr } from "../../i18n";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import MobileControls from "../../components/MobileControls";
import { useEngineInputStore } from "../../engine/input";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { caps, full, need, patches, type ForestSession } from "./session";
import { drawMap, drawValley } from "./map";
import { gate, meadow, lookout } from "./valley";
import { useChimes } from "./useChimes";
import "./forest.css";

function Cap({ kind }: { kind: number }) {
  return (
    <svg viewBox="0 0 32 32" width="29" height="29" aria-hidden="true">
      <path d="M12 15h8l2 11c0 5-12 5-12 0Z" fill="#ffebbd" />
      <path d="M12 16h8l1 6c-3-2-6-2-10-1Z" fill="#ebaa79" />
      <path
        d="M2 15C2 9 9 3 16 3s14 6 14 12c0 5-28 5-28 0"
        fill={caps[kind].color}
        stroke="#ffe2af"
        strokeWidth="1.2"
      />
      <path d="M3 14Q16 18 29 14c0 5-26 5-26 0" fill="#742239" opacity=".35" />
      <g fill="#fffbd6">
        <circle cx="10" cy="11" r="2.6" />
        <circle cx="18" cy="7" r="2" />
        <circle cx="23" cy="12" r="2.1" />
      </g>
    </svg>
  );
}

const paths = {
  back: "M20 12H4m7-7-7 7 7 7",
  guide: "M12 6q-5-4-10-2v15q6-2 10 2 4-4 10-2V4q-5-2-10 2v15",
  water: "M12 2Q5 11 5 15a7 7 0 0 0 14 0q0-4-7-13ZM9 15q0 2 2 3",
  hill: "m2 19 8-14 5 9 3-5 5 10Zm5-9 3 2 3-2",
  crown: "M4 16 2 6l6 5 4-8 4 8 6-5-2 10Zm1 4h14",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

function Navigator({ session }: { session: ForestSession }) {
  const chart = useRef<HTMLCanvasElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  const distance = useRef<HTMLSpanElement>(null);
  const { won, crowns } = session.snapshot();
  const compassLabel = full(session.snapshot()) ? tr("Face the Sun crown") : tr("Face the next mushroom");
  useEffect(() => {
    const c = chart.current?.getContext("2d");
    if (!c) return;
    const land = drawValley();
    let frame = 0,
      next = 0,
      refresh = 0;
    let x = Infinity,
      z = Infinity,
      yaw = Infinity,
      previous: ReturnType<typeof session.snapshot> | undefined;
    const show = (t: number) => {
      frame = requestAnimationFrame(show);
      if (t < next || session.snapshot().guide) return;
      next = t + 1000 / 30;
      const still =
        Math.abs(session.x - x) < 0.02 &&
        Math.abs(session.z - z) < 0.02 &&
        Math.abs(session.yaw - yaw) < 0.002;
      if (t < refresh && previous === session.snapshot() && still) return;
      refresh = t + 500;
      x = session.x;
      z = session.z;
      yaw = session.yaw;
      previous = session.snapshot();
      drawMap(c, land, session, Date.now());
      if (arrow.current) arrow.current.style.transform = "rotate(" + session.heading + "rad)";
      if (distance.current) {
        const label = session.target ? session.meters + " m" : "–";
        if (distance.current.textContent !== label) distance.current.textContent = label;
      }
    };
    show(0);
    return () => cancelAnimationFrame(frame);
  }, [session]);
  return (
    <div className="fw-nav">
      <button
        className="fw-map"
        aria-label={tr("Face the return portal")}
        title={tr("Face the return portal")}
        onClick={() => {
          session.focus = gate;
        }}
      >
        <canvas width="320" height="320" ref={chart} aria-hidden="true" />
      </button>
      {won ? (
        <button className="fw-compass" aria-label={tr("Collected crowns")} onClick={() => session.guide(true)}>
          <Icon name="crown" />
          {crowns}
        </button>
      ) : (
        <button
          aria-label={compassLabel}
          title={compassLabel}
          className="fw-compass"
          onClick={() => {
            session.focus = session.target;
          }}
        >
          <svg ref={arrow} width="23" height="23" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="none" stroke="#edffda77" />
            <path d="M12 3 6 18l6-3 6 3Z" fill="#ffdd77" />
            <path d="M12 3v12l6 3Z" fill="#ffa63a" />
          </svg>
          <span ref={distance} />
        </button>
      )}
    </div>
  );
}

function Guide({
  session,
  run,
  sound,
  toggle,
}: {
  session: ForestSession;
  run: () => void;
  sound: boolean;
  toggle: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { basket, won, crowns, saved } = session.snapshot();
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="fw-guide"
      aria-label={tr("Fablewood field guide")}
      onCancel={(e) => {
        e.preventDefault();
        session.guide(false);
      }}
      onClick={(e) => {
        if (e.target === ref.current) session.guide(false);
      }}
    >
      <article>
        <div className="fw-heading">
          <div>
            <small>{tr("FIELD GUIDE")}</small>
            <h1>{tr("Fablewood")}</h1>
          </div>
          <button onClick={() => session.guide(false)} aria-label={tr("Close guide")}>
            ✕
          </button>
        </div>
        <div className="fw-list">
          {basket.map((n, i) => (
            <div key={i}>
              <Cap kind={i} />
              {caps[i].name}
              <strong>
                {n} / {need}
              </strong>
            </div>
          ))}
        </div>
        <p>
          {tr("Walk up to mushrooms to pick them. Water a sprout to grow it in a second, or let it grow for a minute. Walk away and come back to pick it again.")}
        </p>
        <p>
          {tr("Find three of each kind to grow a Sun crown on the hill. Tap the compass to face your next find.")}
        </p>
        <p>
          {tr("Tap the map to face the purple portal in the meadow. Walk through it or tap the portal to return to the hall.")}
        </p>
        <div className="fw-heading">
          <span>
            <Icon name="crown" /> {crowns} {tr("collected")}
          </span>
          <small>{saved ? tr("Saved on this device") : tr("This visit only")}</small>
        </div>
        {won && (
          <button className="fw-primary" onClick={() => session.again()}>
            {tr("Start a new basket")}
          </button>
        )}
        <div className="fw-places">
          <button onClick={() => session.travel(meadow)}>{tr("Meadow")}</button>
          <button onClick={() => session.travel(lookout)}>
            <Icon name="hill" /> {tr("Hilltop")}
          </button>
        </div>
        <div className="fw-extras">
          <button onClick={toggle} aria-pressed={sound}>
            {tr("Sound")} {sound ? "on" : "off"}
          </button>
          <button onClick={run}>{tr("Pine Run ↗")}</button>
        </div>
      </article>
    </dialog>
  );
}

type Props = { session: ForestSession; enabled: boolean; leave: () => void; run: () => void };

export default function ForestHud({ session, enabled, leave, run }: Props) {
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const { last, sprout, guide, basket, won } = view;
  const store = useEngineInputStore();
  const mobile = useIsMobileUi();
  const [notice, setNotice] = useState(true);
  const [sound, setSound] = useState(true);
  useChimes(session, sound && enabled);
  useLayoutEffect(() => {
    releaseMovementInput(store);
    return () => releaseMovementInput(store);
  }, [store, guide, view.trip]);
  useEffect(() => {
    setNotice(true);
    const timer = setTimeout(() => setNotice(false), last ? 1850 : 7000);
    return () => clearTimeout(timer);
  }, [last, view.trip]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!enabled || guide || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") leave();
      if (e.code === "KeyE") session.water();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [session, enabled, guide, leave]);
  const picked = last && patches[last.id].kind;
  return (
    <section aria-label={tr("Fablewood")} className="fw-ui">
      <div className="fw-top">
        <button onClick={leave} aria-label={tr("Leave Fablewood")}>
          <Icon name="back" />
          <b>{tr("Hall")}</b>
        </button>
        <button className="fw-basket" aria-label={tr("Open field guide")} onClick={() => session.guide(true)}>
          <span className="fw-title">
            <Icon name="guide" /> {tr("Fablewood")}
          </span>
          {basket.map((n, i) => (
            <span className="fw-count" key={i} aria-label={caps[i].name + " " + n + " / " + need}>
              <Cap kind={i} />
              {n}
              <small>/{need}</small>
            </span>
          ))}
          <span className="fw-book">
            <Icon name="guide" />
          </span>
        </button>
        <Navigator session={session} />
      </div>
      <div className="fw-notice" role="status">
        {won ? (
          <button className="fw-primary" onClick={() => session.again()}>
            <Icon name="crown" /> {tr("Sun crown found · Play again")}
          </button>
        ) : full(view) ? (
          <button className="fw-primary" onClick={() => session.travel(lookout)}>
            <Icon name="hill" /> {tr("Find the Sun crown · Hilltop")}
          </button>
        ) : notice && (picked !== null || (view.start === meadow && basket.every((n) => !n))) ? (
          <span key={last?.at}>
            {picked === null ? (
              tr("Walk up to mushrooms to pick them")
            ) : last?.watered ? (
              tr("Watered! Step away, then return")
            ) : (
              <>
                <Cap kind={picked} />
                +1 {caps[picked].name}
              </>
            )}
          </span>
        ) : null}
      </div>
      {sprout !== null && enabled && !guide && (
        <button className="fw-water fw-primary" aria-label={tr("Water sprout")} onClick={() => session.water()}>
          <Icon name="water" /> {tr("Water")}{!mobile && " · E"}
        </button>
      )}
      {guide && <Guide session={session} run={run} sound={sound} toggle={() => setSound((s) => !s)} />}
      {mobile ? (
        <MobileControls controlsEnabled={enabled && !guide} />
      ) : (
        <div className="fw-keys">{tr("WASD to move · Space to jump · Drag to look")}</div>
      )}
    </section>
  );
}
