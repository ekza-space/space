// The same little theatre runs in the plaza and as a self-contained performance.
// The host supplies the calendar and owns opening and closing the performance.
export const speakers = ["mary", "joseph", "child", "shepherd", "shepherd2", "magus", "magus2"] as const;
export type Speaker = typeof speakers[number];
export type StageLight = { daylight: { value: number } };
export type Motion = {
  time: number;
  birth: number;
  shepherds: number;
  magi: number;
  active: Speaker | null;
  reduced: boolean;
};

export function tableau(born: boolean): Motion {
  return { time: 0, birth: born ? 1 : 0, shepherds: 1, magi: 1, active: null, reduced: false };
}

export function celebration(at: Date): "eve" | "feast" | null {
  // One midnight across clients. January follows Moscow / Dar es Salaam.
  // Keep the existing December window in UTC.
  const january = new Date(at.getTime() + 3 * 3_600_000);
  if (january.getUTCMonth() === 0) {
    const day = january.getUTCDate();
    if (day === 6) return "eve";
    if (day === 7 || day === 8) return "feast";
  }
  if (at.getUTCMonth() === 11) {
    const day = at.getUTCDate();
    if (day === 24) return "eve";
    if (day === 25 || day === 26) return "feast";
  }
  return null;
}

export const prologue = [
  { id: "town", seconds: 8, voice: null },
  { id: "joseph", seconds: 8, voice: "joseph" },
  { id: "mary", seconds: 8, voice: "mary" },
  { id: "waiting", seconds: 7, voice: null },
] as const;
export const film = [
  ...prologue,
  { id: "birth", seconds: 9, voice: "child" },
  { id: "angel", seconds: 9, voice: null },
  { id: "flock", seconds: 8, voice: "shepherd" },
  { id: "witness", seconds: 7, voice: "shepherd2" },
  { id: "star", seconds: 8, voice: "magus" },
  { id: "gifts", seconds: 8, voice: "magus2" },
  { id: "heart", seconds: 7, voice: "mary" },
  { id: "peace", seconds: 9, voice: null },
] as const;
const flockEntry = film.findIndex(cut => cut.id === "flock");
const magiEntry = film.findIndex(cut => cut.id === "star");
export type Shot = typeof film[number]["id"];
type Panel = "film" | "cast" | "talk" | "end";
type View = {
  panel: Panel;
  speaker: Speaker | null;
  born: boolean;
  index: number;
  paused: boolean;
};
export function ease(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

// One clock for captions, camera, star and cast. Frames never trigger React
// renders. Notify subscribers only on a cut or explicit viewer action.
export class Screening {
  private view: View;
  private listeners = new Set<() => void>();
  private elapsed = 0;
  private interrupted: "film" | "end" = "film";
  constructor(born: boolean, speaker?: Speaker) {
    this.view = { born, index: 0, panel: speaker ? "talk" : "film", paused: false, speaker: speaker ?? null };
  }
  snapshot = () => this.view;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  private change(next: Partial<View>) {
    this.view = { ...this.view, ...next };
    this.listeners.forEach(fn => fn());
  }
  get count() { return this.view.born ? film.length : prologue.length; }
  get progress() { return this.elapsed / film[this.view.index].seconds; }
  setBorn(born: boolean) {
    if (this.view.born === born) return;
    if (born && this.view.panel === "end") {
      this.change({ born });
      this.jump(prologue.length);
      return;
    }
    if (born && this.interrupted === "end") {
      this.interrupted = "film";
      this.elapsed = 0;
      this.change({ born, index: prologue.length });
      return;
    }
    if (!born && this.view.index >= prologue.length) {
      this.elapsed = 0;
      this.change({ born, index: 0 });
    } else this.change({ born });
  }
  toggle() {
    if (this.view.panel === "film") this.change({ paused: !this.view.paused });
  }
  jump(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return;
    this.elapsed = 0;
    this.interrupted = "film";
    this.change({ index, panel: "film", speaker: null });
  }
  next() {
    if (this.view.index + 1 < this.count) this.jump(this.view.index + 1);
    else this.change({ panel: "end", paused: false, speaker: null });
  }
  inspect(speaker?: Speaker) {
    if (this.view.panel === "film" || this.view.panel === "end") this.interrupted = this.view.panel;
    this.change({ panel: speaker ? "talk" : "cast", speaker: speaker ?? null });
  }
  resume() { this.change({ panel: this.interrupted, speaker: null }); }
  advance(seconds: number) {
    if (this.view.paused || this.view.panel !== "film" || seconds <= 0 || !Number.isFinite(seconds)) return;
    this.elapsed += seconds;
    if (this.progress >= 1) {
      this.elapsed = film[this.view.index].seconds;
      this.next();
    }
  }
  pose(m: Motion) {
    const { panel, speaker, born, index } = this.view;
    if (panel !== "film") {
      m.shepherds = m.magi = 1;
      m.birth = born ? 1 : 0;
      m.active = speaker;
      return;
    }
    const cut = film[index];
    const t = m.reduced ? 1 : this.progress;
    m.active = cut.voice;
    m.birth = cut.id === "birth" ? ease((t - .08) * 2.45) : Number(index > prologue.length);
    m.shepherds = cut.id === "flock" ? ease(t * 1.65) : Number(index > flockEntry);
    m.magi = cut.id === "star" ? ease(t * 1.34) : Number(index > magiEntry);
  }
}
