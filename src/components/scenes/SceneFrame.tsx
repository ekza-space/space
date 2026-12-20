import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

export type ScenePhase = "loading" | "ready" | "recovering" | "error";
export type ReportScene = (phase: ScenePhase) => void;

/** Mounted alongside the floor and player, inside the Rapier suspense boundary. */
export function SceneFrame({ report }: { report: ReportScene }) {
  const canvas = useThree((state) => state.gl.domElement);
  const completedFrame = useRef(false);
  const reported = useRef(false);
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      completedFrame.current = false;
      reported.current = true;
      report("recovering");
    };
    const restored = () => {
      // Three restores renderer state. Wait for a rendered frame before unblocking.
      completedFrame.current = false;
      reported.current = false;
      report("loading");
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }, [canvas, report]);

  useFrame(({ gl }) => {
    if (reported.current || document.hidden || gl.getContext().isContextLost()) return;
    // R3F invokes callbacks *before* rendering. The next tick confirms a draw.
    if (completedFrame.current && gl.info.render.calls > 0) {
      reported.current = true;
      report("ready");
    }
    completedFrame.current = true;
  });
  return null;
}
