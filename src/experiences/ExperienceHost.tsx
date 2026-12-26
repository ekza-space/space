import { tr } from "../i18n";
import * as React from "react";
import * as Fiber from "@react-three/fiber";
import * as THREE from "three";
import { GameCamera } from "./GameCamera";
import { loadExperience } from "./loader";
import { SandboxGame } from "./sandbox";
import type { ExperienceDefinition, ExperienceSession } from "./contract";
import "./experience.css";

type Placement = { standalone?: boolean; releaseId: string; instanceId: string; manifestUrl?: string };
type Run =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; mode: "scene"; game: ExperienceDefinition; session: ExperienceSession }
  | { status: "ready"; mode: "frame"; url: string; saved: unknown; save: (data: unknown) => void };

type Host = {
  active: boolean;
  standalone: boolean;
  openStandalone: (releaseId: string, instanceId: string) => void;
  instanceId: string | null;
  releaseId: string | null;
  status: Run["status"];
  run: Run;
  open: (releaseId: string, instanceId: string, manifestUrl?: string) => void;
  close: () => void;
  fail: (error: Error) => void;
};

const Context = React.createContext<Host | null>(null);
export function useExperience() {
  const host = React.useContext(Context);
  if (!host) throw new Error("Missing ExperienceProvider");
  return host;
}

class GameBoundary extends React.Component<{
  children: React.ReactNode; fail: (error: Error) => void;
}, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { this.props.fail(error); }
  render() { return this.state.failed ? null : this.props.children; }
}

const runtime = { React, THREE, fiber: Fiber };

function readSave(key: string): unknown {
  try {
    const json = localStorage.getItem(key);
    return json ? JSON.parse(json) : null;
  } catch { return null; }
}

type ProviderProps = { scope: string; children: React.ReactNode };

export function ExperienceProvider({ scope, children }: ProviderProps) {
  const [sessionScope, setSessionScope] = React.useState(scope);
  const [target, setTarget] = React.useState<Placement | null>(null);
  const [run, setRun] = React.useState<Run>({ status: "idle" });
  const releaseResources = React.useRef<null | (() => void)>(null);
  // Reset the game before rendering the next room, without destroying the
  // enclosing world canvas. Cancel pending loads before the next paint.
  if (sessionScope !== scope) {
    setSessionScope(scope);
    setTarget(null);
    setRun({ status: "idle" });
  }
  React.useLayoutEffect(() => () => releaseResources.current?.(), [scope]);
  const open = React.useCallback((releaseId: string, instanceId: string, manifestUrl?: string) => {
    setRun({ status: "loading" });
    setTarget({ releaseId, instanceId, manifestUrl });
  }, []);
  const openStandalone = React.useCallback((releaseId: string, instanceId: string) => {
    setRun({ status: "loading" });
    setTarget({ releaseId, instanceId, standalone: true });
  }, []);
  const close = React.useCallback(() => {
    setTarget(null);
    setRun({ status: "idle" });
  }, []);
  const fail = React.useCallback((error: Error) => {
    releaseResources.current?.();
    setRun({ status: "error", message: error.message || tr("Не удалось открыть игру") });
  }, []);

  React.useEffect(() => {
    if (!target) return;
    const controller = new AbortController();
    let destroy: (() => void) | undefined;
    const key = "ekza.experience.v1:" + JSON.stringify([target.standalone ? "games" : scope, target.instanceId, target.releaseId]);
    const saved = readSave(key);
    const save = (data: unknown) => {
      if (controller.signal.aborted) return;
      const json = JSON.stringify(data);
      if (typeof json !== "string" || new TextEncoder().encode(json).byteLength > 128 * 1024) {
        throw new Error(tr("Снимок партии слишком велик"));
      }
      try { localStorage.setItem(key, json); }
      catch { /* Private browsing and quota limits still allow playing in memory. */ }
    };
    const { releaseId, manifestUrl } = target;
    async function start() {
      const release = await loadExperience(releaseId, controller.signal, manifestUrl);
      if (controller.signal.aborted) {
        if (release.mode === "frame") release.dispose();
        return;
      }
      if (release.mode === "frame") {
        destroy = () => release.dispose();
        setRun({ status: "ready", mode: "frame", url: release.url, saved, save });
      } else {
        const game = release.factory(runtime);
        if (!game || typeof game.createSession !== "function" || !game.Scene || !game.Hud) {
          throw new Error(tr("Выпуск не поддерживает контракт сцены"));
        }
        const session = game.createSession({ saved, save });
        if (!session || typeof session !== "object") throw new Error(tr("Сессия игры не создана"));
        destroy = () => session.dispose?.();
        setRun({ status: "ready", mode: "scene", game, session });
      }
    }
    const dispose = () => {
      if (controller.signal.aborted) return;
      controller.abort();
      try { destroy?.(); } catch (e) { console.warn("Experience disposal failed", e); }
      if (releaseResources.current === dispose) releaseResources.current = null;
    };
    releaseResources.current = dispose;
    start().catch((e: unknown) => {
      if (!controller.signal.aborted) fail(e instanceof Error ? e : new Error(String(e)));
    });
    return dispose;
  }, [scope, target, fail]);

  React.useEffect(() => {
    if (!target) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [target, close]);

  const host = React.useMemo<Host>(() => ({
    active: !!target, standalone: !!target?.standalone, openStandalone, instanceId: target?.instanceId ?? null, releaseId: target?.releaseId ?? null,
    status: run.status, run, open, close, fail,
  }), [target, run, open, openStandalone, close, fail]);

  return <Context.Provider value={host}>
    {children}
    {target && <div className="ex-layer" data-experience-status={run.status} data-experience-mode={run.status === "ready" ? run.mode : undefined}>
      {run.status === "ready" && <GameBoundary fail={fail}>
        {run.mode === "scene"
          ? <run.game.Hud session={run.session} onExit={close} />
          : <SandboxGame url={run.url} saved={run.saved} save={run.save} onExit={close} />}
      </GameBoundary>}
      {(run.status === "loading" || run.status === "error") && <div className="ex-status">
        <p role="status">{run.status === "error" ? run.message : tr("Загружаем игру…")}</p>
        <button onClick={close}>{tr("Вернуться")}</button>
      </div>}
      {run.status === "ready" && <button className="ex-exit" onClick={close} aria-label={tr("Выйти из игры")} title={tr("Выйти из игры (Esc)")}>×</button>}
    </div>}
  </Context.Provider>;
}

/** Mount under the placement's transformed group, or at origin in a standalone Canvas. */
export function ExperienceStage({ releaseId, instanceId }: Placement) {
  const host = useExperience();
  const { run } = host;
  if (host.instanceId !== instanceId || host.releaseId !== releaseId || run.status !== "ready" || run.mode !== "scene") return null;
  return <GameBoundary fail={host.fail}>
    <GameCamera><run.game.Scene session={run.session} /></GameCamera>
  </GameBoundary>;
}
