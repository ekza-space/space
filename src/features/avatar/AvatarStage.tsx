import { tr } from "../../i18n";
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { AvatarInstance } from "./AvatarInstance";
import { WardrobeIcon as Icon } from "./WardrobeIcon";
import { loadHubModel } from "./hubLibrary";
import type { Look } from "./wardrobe";

type StageProps = {
  look: Look;
  ready: boolean;
  canStep: boolean;
  step: (direction: -1 | 1 | "shuffle") => void;
  onReady: (reference: string) => void;
};

// Keep the game and preview independent. One small canvas for the open
// wardrobe, capped at 30 fps, with the same rig, clips and lighting units.
function PreviewClock() {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) invalidate(); }, 1000 / 30);
    return () => clearInterval(timer);
  }, [invalidate]);
  return null;
}

function Ready({ reference, onReady }: Pick<StageProps, "onReady"> & { reference: string }) {
  useEffect(() => { onReady(reference); }, [onReady, reference]);
  return null;
}

class PreviewBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function AvatarStage({ look, ready, canStep, step, onReady }: StageProps) {
  const { reference, builtinId } = look;
  const [attempt, setAttempt] = useState(0);
  const [model, setModel] = useState<{ reference: string; url: string }>();
  const [error, setError] = useState("");
  const [canvasGeneration, setCanvasGeneration] = useState(0);
  const broken = useRef(false);
  const [walking, setWalking] = useState(false);
  const [degrees, setDegrees] = useState(0);
  const drag = useRef<{ id: number; x: number; angle: number } | undefined>(undefined);
  const url = builtinId ? reference : model?.reference === reference ? model.url : "";

  useEffect(() => {
    if (broken.current) {
      broken.current = false;
      setCanvasGeneration(n => n + 1);
    }
    setError("");
    setDegrees(0);
    setModel(undefined);
    if (builtinId) return;
    let objectUrl = "";
    const controller = new AbortController();
    // Don't start a multi-megabyte transfer for each card passed with the arrows.
    const timer = setTimeout(() => {
      void loadHubModel(reference, controller.signal).then(blob => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setModel({ reference, url: objectUrl });
      }, () => {
        if (!controller.signal.aborted) setError((tr("Could not load") + " ") + look.name);
      });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (objectUrl) {
        useLoader.clear(GLTFLoader, objectUrl);
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [reference, builtinId, look.name, attempt]);

  const rotate = (angle: number) => setDegrees((Math.round(angle) % 360 + 360) % 360);
  return (
    <section className="av-stage" aria-label={tr("Avatar preview")}>
      <div className="av-orbit" aria-hidden="true"><i /><i /><i /></div>
      <div className="av-platform" aria-hidden="true" />
      <div
        className="av-turntable" role="slider" aria-label={tr("Rotate avatar")} tabIndex={0}
        aria-valuemin={0} aria-valuemax={359} aria-valuenow={degrees}
        onKeyDown={event => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            event.stopPropagation();
            rotate(degrees + (event.key === "ArrowLeft" ? -30 : 30));
          }
        }}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          drag.current = { id: event.pointerId, x: event.clientX, angle: degrees };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          const origin = drag.current;
          if (origin?.id === event.pointerId) rotate(origin.angle + (event.clientX - origin.x) * 0.9);
        }}
        onLostPointerCapture={() => { drag.current = undefined; }}
      >
        <PreviewBoundary key={canvasGeneration} onError={() => {
          broken.current = true;
          onReady("");
          setError(tr("3D preview unavailable"));
        }}>
          <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [0, 0, 4], fov: 33 }}
            gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}>
            <PreviewClock />
            <hemisphereLight args={["#ffffff", "#bdcafe", 1.75]} />
            <directionalLight position={[-3, 4, 5]} intensity={2} />
            <directionalLight position={[3, 2, -3]} color="#91efff" intensity={2.4} />
            <Suspense fallback={null}>
              {url && <group key={url} position={[0, -1, 0]} rotation={[0, degrees * Math.PI / 180, 0]}>
                <AvatarInstance url={url} animState={walking ? "walk" : "idle"} targetHeight={2}
                  avatarHeightScale={1} sharedHipsPosition={false} castShadow={false} />
                <Ready reference={reference} onReady={onReady} />
              </group>}
            </Suspense>
          </Canvas>
        </PreviewBoundary>
      </div>
      {!ready && !error && <div className="av-wait" role="status"><span />{tr("Loading")} {look.name}…</div>}
      {error && <div className="av-wait" role="alert">
        {error}
        <button type="button" onClick={() => setAttempt(a => a + 1)}>{tr("Retry preview")}</button>
      </div>}
      {canStep && <>
        <button className="av-prev" type="button" aria-label={tr("Previous avatar")} onClick={() => step(-1)}><Icon name="left" size={24} /></button>
        <button className="av-next" type="button" aria-label={tr("Next avatar")} onClick={() => step(1)}><Icon name="right" size={24} /></button>
        <button className="av-random" type="button" aria-label={tr("Random avatar")} title={tr("Random avatar")} onClick={() => step("shuffle")}>
          <Icon name="shuffle" />
        </button>
      </>}
      <button type="button" className="av-motion" aria-pressed={walking} onClick={() => setWalking(!walking)}>
        <Icon name="walk" size={18} /> {tr("Walk")}
      </button>
      <div className="av-turn-hint"><Icon name="turn" size={18} /> {tr("Drag to turn")}</div>
    </section>
  );
}
