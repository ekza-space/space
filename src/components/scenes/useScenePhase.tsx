import { tr } from "../../i18n";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { ScenePhase } from "./SceneFrame";

type SceneAccess = "waiting" | "unavailable" | "available";

export function useScenePhase(roomId?: string, access: SceneAccess = "available") {
  const [state, setState] = useState<{ roomId?: string; access: SceneAccess; phase: ScenePhase }>();
  const phase = access === "unavailable" ? "error"
    : state && state.roomId === roomId && state.access === access ? state.phase : "loading";
  const report = useCallback((next: ScenePhase) => {
    if (next === "ready" && access !== "available") return;
    setState({ roomId, access, phase: next });
  }, [roomId, access]);

  useLayoutEffect(() => {
    // Changing access on the same route invalidates a previously drawn world.
    report("loading");
    performance.clearMarks("ekza:playable");
  }, [report]);

  useLayoutEffect(() => {
    performance.clearMarks("ekza:online");
    return () => {
      const root = document.documentElement.dataset;
      root.ekzaScene = "loading";
      delete root.ekzaRoom;
    };
  }, [roomId]);

  useLayoutEffect(() => {
    if (!roomId) return;
    const root = document.documentElement.dataset;
    root.ekzaRoom = roomId;
    root.ekzaScene = phase === "recovering" ? "loading" : phase;
    if (phase === "ready" && !performance.getEntriesByName("ekza:playable").length) {
      performance.mark("ekza:playable");
    }
  }, [phase, roomId]);

  useEffect(() => {
    if (!roomId || (phase !== "loading" && phase !== "recovering")) return;
    let timer: number | undefined;
    const watch = () => {
      window.clearTimeout(timer);
      if (!document.hidden) {
        timer = window.setTimeout(() => report("error"), phase === "recovering" ? 12_000 : 30_000);
      }
    };
    watch();
    document.addEventListener("visibilitychange", watch);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", watch);
    };
  }, [roomId, phase, report]);
  return { phase, report };
}

export function SceneProgress({ phase }: { phase: ScenePhase }) {
  if (phase === "ready") return null;
  return (
    <div role="status" className="fixed inset-0 z-[9400] flex flex-col items-center justify-center gap-4 bg-[#05060a] p-6 text-center text-white">
      {phase === "loading" && tr("Preparing your space…")}
      {phase === "recovering" && tr("Restoring 3D…")}
      {phase === "error" && (
        <>
          <span>{tr("The space could not start.")}</span>
          <button type="button" className="rounded-lg bg-cyan-300 px-4 py-3 text-black" onClick={() => window.location.reload()}>
            {tr("Reload space")}
          </button>
        </>
      )}
    </div>
  );
}
