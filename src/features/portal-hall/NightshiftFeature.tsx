import { useLayoutEffect, useRef, useState } from "react";
import kitten from "./nightshift-kitten.webp";
import demo from "./nightshift-demo.mp4";
import "./nightshift-feature.css";

function PlayIcon() {
  return (
    <svg aria-hidden="true" width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
      <path d="M1 1Q1 0 2 0.5L11 6Q12.5 7 11 8L2 13.5Q1 14 1 13Z" />
    </svg>
  );
}

export function NightshiftCard({ play, watch }: { play: () => void; watch: () => void }) {
  return (
    <section className="hall-night" aria-label="Nightshift">
      <img src={kitten} alt="Orbit Kitten with a sniper rifle" draggable={false} />
      <small>Orbit Kitten</small>
      <strong>Nightshift</strong>
      <div>
        <button className="hall-night-play" aria-label="Play Nightshift" onClick={play}>
          <PlayIcon /> <span>Play</span>
          <span>Nightshift</span>
        </button>
        <button
          className="hall-night-watch"
          aria-label="Watch Nightshift demo"
          aria-haspopup="dialog"
          onClick={watch}
        >
          Demo
        </button>
      </div>
    </section>
  );
}

export function NightshiftDemo({ play, close }: { play: () => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const video = dialog.querySelector("video");
    dialog.showModal();
    return () => {
      video?.pause();
      dialog.close();
    };
  }, []);
  return (
    <dialog ref={ref} className="hall-night-demo" aria-label="Nightshift demo" onCancel={close}>
      <header>
        <div>
          <strong>Nightshift</strong>
          <small>Pier 09 · Solo vs bots</small>
        </div>
        <button className="hall-night-play" onClick={play}>
          <PlayIcon /> Play Nightshift
        </button>
        <button aria-label="Close demo" onClick={close}>
          ×
        </button>
      </header>
      {failed ? (
        <p role="status">The preview couldn’t load. You can still play Nightshift.</p>
      ) : (
        <video
          src={demo}
          muted
          autoPlay
          playsInline
          controls
          loop
          onError={() => setFailed(true)}
          aria-label="Orbit Kitten covers your advance on Pier 09"
        />
      )}
    </dialog>
  );
}
