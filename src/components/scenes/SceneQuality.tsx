import { tr } from "../../i18n";
import { getAvatarModelBufferCacheStats } from "@ekza/avatar-renderer/model";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { version } from "../../../package.json";
import { AdaptiveQuality, FrameSampler, readQualityOptions, renderBudget, type Quality } from "../../features/scenes/sceneQuality";
import type { RealtimeSocket } from "../../realtime/protocol";

// Only a bundled chunk's hash, never the page URL, query or native user agent.
const build = new URL(import.meta.url).pathname.match(/-([\w-]{8})\.js$/)?.[1] ?? "dev";

function markTime(name: string) {
  const marks = performance.getEntriesByName(name, "mark");
  return marks.length ? Math.round(marks[marks.length - 1].startTime) : "–";
}

type MonitorProps = {
  paused: boolean;
  online: boolean;
  epoch: number;
  reconnects: RefObject<number>;
  hud: RefObject<HTMLPreElement | null>;
  tier: Quality;
  locked: boolean;
  setTier: (next: Quality) => void;
  grass: number;
};

function SceneMonitor({ paused, online, epoch, reconnects, hud, tier, locked, setTier, grass }: MonitorProps) {
  const [frames] = useState(() => new FrameSampler());
  const [quality] = useState(() => new AdaptiveQuality(tier));
  useEffect(() => {
    const reset = () => {
      frames.reset();
      quality.resetWindow();
    };
    reset();
    document.addEventListener("visibilitychange", reset);
    return () => document.removeEventListener("visibilitychange", reset);
  }, [frames, paused, quality]);

  useFrame(({ gl, scene }) => {
    if (paused || document.hidden) return;
    const report = frames.sample(performance.now());
    if (!report) return;
    const next = locked ? tier : quality.observe(report.p95);
    if (next !== tier) setTier(next);

    // useFrame runs before render. Read counters for the last complete frame.
    if (!hud.current) return;
    const { render, memory } = gl.info;
    const avatars = getAvatarModelBufferCacheStats();
    let errors = 0;
    let models = 0;
    scene.traverse((object) => {
      if (object.userData.ekzaModelRoot === true) models++;
      if (object.userData.ekzaModelError === true) errors++;
    });
    hud.current.textContent = [
      `Web ${version} ${build} · ${tier}${locked ? " fixed" : ""} · DPR ${gl.getPixelRatio()}`,
      `p50 ${report.p50.toFixed(1)} / p95 ${report.p95.toFixed(1)} ms · >100 ms ${report.pauses}`,
      `calls ${render.calls} · tris ${render.triangles}`,
      `grass ${grass} · points ${render.points}`,
      `textures ${memory.textures} · geometries ${memory.geometries}`,
      `VRM buffers ${avatars.successfulEntries} · ${(avatars.successfulBytes / 1048576).toFixed(2)} MiB · pending ${avatars.pendingEntries}`,
      `playable ${markTime("ekza:playable")} · online ${online ? markTime("ekza:online") : "–"} ms`,
      `joins ${epoch} · reconnects ${reconnects.current} · models ${models} · model errors ${errors}`,
    ].join("\n");
  });
  return null;
}

export function useSceneQuality({
  roomId, mobileUi, grassLimit, paused, socket, epoch, online,
}: {
  roomId?: string;
  mobileUi: boolean;
  grassLimit: number;
  paused: boolean;
  socket: RealtimeSocket | null;
  epoch: number;
  online: boolean;
}) {
  const search = window.location.search;
  const options = useMemo(() => readQualityOptions(search), [search]);
  const [adaptiveTier, setTier] = useState<Quality>(() => mobileUi ? "balanced" : "high");
  const tier = options.locked ?? adaptiveTier;
  const hud = useRef<HTMLPreElement>(null);
  const reconnects = useRef(0);
  useEffect(() => {
    if (!options.stats || !socket?.io) return;
    const countReconnect = () => { reconnects.current++; };
    socket.io.on("reconnect", countReconnect);
    return () => { socket.io.off("reconnect", countReconnect); };
  }, [options.stats, socket]);

  const budget = renderBudget(tier, grassLimit, options);
  return {
    ...budget,
    overlay: options.stats && !paused && (
      <pre
        key={roomId}
        ref={hud}
        style={{
          position: "fixed", right: "max(8px, env(safe-area-inset-right))",
          // Sit above the joystick on phones and below the desktop header.
          bottom: mobileUi ? "calc(env(safe-area-inset-bottom) + 9rem)" : undefined,
          top: mobileUi ? undefined : "calc(env(safe-area-inset-top) + 5rem)",
          background: "rgba(0,0,0,0.88)", color: "white", font: "11px/1.4 monospace",
          pointerEvents: "none", zIndex: 9001, margin: 0, padding: 8,
        }}
      >
        {tr("Sampling frames…")}
      </pre>
    ),
    monitor: (
      <SceneMonitor
        paused={paused}
        epoch={epoch}
        online={online}
        reconnects={reconnects}
        hud={hud}
        tier={tier}
        locked={Boolean(options.locked)}
        setTier={setTier}
        grass={budget.grass}
      />
    ),
  };
}
