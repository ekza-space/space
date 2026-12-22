import { catalog, type GameId } from "./catalog";
import type { Input, Round, Scene, Status } from "./contract";
import { readRecord, saveRecord } from "./records";
import { inside } from "./grid";

export type Phase = "loading" | "unavailable" | "ready" | "playing" | "paused" | "won" | "lost";
type Snapshot = {
  phase: Phase;
  attempt: number;
  scene?: Scene;
  status?: Status;
  best?: number;
  local: boolean;
};

export class ArcadeSession {
  readonly game;
  private state: Snapshot = { phase: "loading", attempt: 0, local: true };
  private listeners = new Set<() => void>();
  private factory?: () => Round;
  private generation = 0;
  round?: Round;
  time = 0;
  // The HUD measures the space left after controls and safe areas.
  viewport?: DOMRect;
  constructor(readonly id: GameId) {
    this.game = catalog[id];
    this.state = { ...this.state, ...readRecord(id) };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.state;
  private update(patch: Partial<Snapshot>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  async load() {
    const generation = ++this.generation;
    try {
      const game = await this.game.load();
      if (this.generation !== generation) return;
      this.factory = game.create;
      this.reset();
    } catch {
      if (this.generation === generation) this.update({ phase: "unavailable" });
    }
  }
  cancel() {
    ++this.generation;
  }
  reset(playing = false) {
    if (!this.factory) return;
    this.round = this.factory();
    this.time = 0;
    this.update({
      phase: playing ? "playing" : "ready",
      attempt: this.state.attempt + 1,
      scene: this.round.scene(),
      status: this.round.status(0),
    });
  }
  pause() {
    if (this.state.phase === "playing") this.update({ phase: "paused" });
  }
  play() {
    if (this.state.phase === "ready" || this.state.phase === "paused") this.update({ phase: "playing" });
  }
  input(input: Input) {
    if (!this.round || this.state.phase !== "playing") return;
    if (
      typeof input === "object" &&
      (!Number.isInteger(input.x) ||
        !Number.isInteger(input.z) ||
        !inside(input, this.round.width, this.round.depth))
    )
      return;
    this.round.input(input, this.time);
    this.publish();
  }
  advance(delta: number) {
    if (!this.round || this.state.phase !== "playing" || !(delta > 0)) return;
    // Bound the timestep even if an inactive WebView resumes between frames.
    this.time += Math.min(delta, 0.1);
    if (this.round.tick?.(this.time)) this.publish();
  }
  private publish() {
    const round = this.round!;
    const status = round.status(this.time);
    let { best, local } = this.state;
    const value = status.record;
    if (
      status.outcome === "won" &&
      value !== undefined &&
      Number.isFinite(value) &&
      value >= 0 &&
      (best === undefined || value < best)
    ) {
      // A second tab may have finished a faster round since this one opened.
      const current = readRecord(this.id).best;
      best = Math.min(current ?? value, value);
      local = best === current || saveRecord(this.id, best);
    }
    this.update({ scene: round.scene(), status, phase: status.outcome ?? "playing", best, local });
  }
}
