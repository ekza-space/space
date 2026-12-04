import * as React from "react";
import * as THREE from "three";
import * as fiber from "@react-three/fiber";
import { createRoot } from "react-dom/client";
import { GameCamera } from "./GameCamera";
import type { ExperienceFactory } from "./contract";

const protocol = "ekza.experience/v1";

/** Author-side adapter bundled into a single offline iframe document. */
export function connectIsolatedGame(factory: ExperienceFactory) {
  function connect(event: MessageEvent) {
    if (event.source !== parent || event.data?.protocol !== protocol ||
        event.data.type !== "connect" || event.ports.length !== 1) return;
    window.removeEventListener("message", connect);
    const port = event.ports[0];
    const reportError = () => port.postMessage({ protocol, type: "error" });
    window.addEventListener("error", reportError);
    window.addEventListener("unhandledrejection", reportError);
    let started = false;
    port.onmessage = ({ data }) => {
      if (started || data?.protocol !== protocol || data.type !== "start") return;
      started = true;
      const game = factory({ React, THREE, fiber });
      const session = game.createSession({
        saved: data.saved,
        save: value => port.postMessage({ protocol, type: "save", value }),
      });
      const exit = () => port.postMessage({ protocol, type: "exit" });
      const root = createRoot(document.getElementById("game")!);
      root.render(<>
        <fiber.Canvas dpr={[1, 1.65]} gl={{ antialias: true, alpha: false }}>
          <color attach="background" args={["#080a0d"]} />
          <ambientLight intensity={0.85} />
          <directionalLight position={[1.5, 3.5, -2]} intensity={3.2} color="#fff1cd" />
          <GameCamera><game.Scene session={session} /></GameCamera>
        </fiber.Canvas>
        <game.Hud session={session} onExit={exit} />
      </>);
      window.addEventListener("keydown", e => { if (e.key === "Escape") exit(); });
      window.addEventListener("pagehide", () => {
        session.dispose?.();
        port.close();
      }, { once: true });
    };
    port.postMessage({ protocol, type: "ready" });
  }
  window.addEventListener("message", connect);
}
