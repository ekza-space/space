import { useUsage } from "../analytics/first-party";
import { tr } from "../i18n";
import { Component, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Canvas } from "@react-three/fiber";
import { ExperienceProvider, ExperienceStage, useExperience } from "./ExperienceHost";
import { useExperienceCatalog } from "./catalog";

const params = new URLSearchParams(window.location.search);
const requestedId = params.get("game") || "computronium";
const pinnedRelease = params.get("release");
const manifestUrl = params.get("manifest") || undefined;
const instanceId = "standalone";

class CanvasBoundary extends Component<{ children: ReactNode; fail: (error: Error) => void }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(error: Error) {
    this.props.fail(/webgl/i.test(error.message) ? new Error(tr("Для сцены нужен браузер с WebGL.")) : error);
  }
  render() {
    if (this.state.error) return null;
    return this.props.children;
  }
}

function Player() {
  useUsage(requestedId === "computronium" ? "computronium" : "experience");
  const { entries, error, loading } = useExperienceCatalog();
  const host = useExperience();
  const started = useRef(false);
  const entry = pinnedRelease ? entries.find(e => e.releaseId === pinnedRelease) : entries.find(e => e.id === requestedId);
  const releaseId = manifestUrl ? pinnedRelease : (pinnedRelease || entry?.releaseId);
  useEffect(() => {
    if (!releaseId || started.current) return;
    started.current = true;
    host.open(releaseId, instanceId, manifestUrl);
  }, [releaseId, host.open]);
  useEffect(() => {
    if (entry) document.title = entry.title + " · Ekza Space";
  }, [entry]);
  return <div className="player-shell">
    {host.run.status === "ready" && host.run.mode === "scene" && host.releaseId && <CanvasBoundary fail={host.fail}>
      <Canvas dpr={[1, 1.65]} gl={{ antialias: true, alpha: false }} camera={{ position: [4, 3, 5] }}>
        <color attach="background" args={["#080a0d"]} />
        <ambientLight intensity={0.85} />
        <directionalLight position={[1.5, 3.5, -2]} intensity={3.2} color="#fff1cd" />
        <ExperienceStage releaseId={host.releaseId} instanceId={instanceId} />
      </Canvas>
    </CanvasBoundary>}
    {!host.active && <div className="player-menu">
      <h1>{entry?.title || tr("Игровая сцена Ekza")}</h1>
      {releaseId ? <button className="ex-launch" onClick={() => host.open(releaseId, instanceId, manifestUrl)}>{tr("Открыть игру")}</button>
        : <p role="status">{error || (loading ? tr("Загрузка каталога…") : tr("Игра не найдена. Проверьте ссылку на выпуск."))}</p>}
    </div>}
  </div>;
}

createRoot(document.querySelector("#player")!).render(
  <ExperienceProvider scope="standalone"><Player /></ExperienceProvider>
);
