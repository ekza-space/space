// A complete protocol-1 scene. Build it independently, then approve its exact release.
export function createExperience({ React, fiber }) {
  const h = React.createElement;

  function createSession({ saved, save }) {
    let lit = saved?.lit === true;
    const subscribers = new Set();
    return {
      snapshot: () => lit,
      subscribe(listener) {
        subscribers.add(listener);
        return () => subscribers.delete(listener);
      },
      toggle() {
        lit = !lit;
        save({ lit });
        subscribers.forEach(listener => listener());
      },
      dispose() { subscribers.clear(); },
    };
  }

  function Scene({ session }) {
    const lit = React.useSyncExternalStore(session.subscribe, session.snapshot);
    const mesh = React.useRef(null);
    fiber.useFrame((_, delta) => { if (mesh.current) mesh.current.rotation.y += delta * 0.35; });
    return h("mesh", { ref: mesh, onClick: event => { event.stopPropagation(); session.toggle(); } },
      h("boxGeometry", { args: [1.3, 1.3, 1.3] }),
      h("meshStandardMaterial", { color: lit ? "#ffcb76" : "#668399", emissive: lit ? "#996019" : "#141f27" }));
  }

  function Hud({ session }) {
    const lit = React.useSyncExternalStore(session.subscribe, session.snapshot);
    return h("button", { type: "button", onClick: session.toggle,
      style: { position: "absolute", bottom: "8%", left: "50%", transform: "translateX(-50%)", padding: "12px 20px", pointerEvents: "auto" } },
      lit ? "Погасить кристалл" : "Зажечь кристалл");
  }
  return { Scene, Hud, createSession };
}
