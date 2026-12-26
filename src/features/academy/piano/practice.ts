import { tr } from "../../../i18n";
import sourcePieces from "./inventions.json";
import { MidiInput, type Transport } from "./midi";
import type { Academy } from "../session";

export const pieces = sourcePieces.map(piece => ({ ...piece, title: tr(piece.title) }));
export type Piece = (typeof pieces)[number];
export type Hand = "both" | "left" | "right";
export const noteName = (m: number) =>
  [tr("До"), tr("До♯"), tr("Ре"), tr("Ре♯"), tr("Ми"), tr("Фа"), tr("Фа♯"), tr("Соль"), tr("Соль♯"), tr("Ля"), tr("Ля♯"), tr("Си")][m % 12] +
  (Math.floor(m / 12) - 1);
export function unpack(row: number[], hand: Hand = "both") {
  const notes = [];
  for (let i = 1; i < row.length; i += 2) {
    const side = row[i + 1] < 0 ? "left" : "right";
    if (hand === "both" || side === hand) notes.push({ midi: row[i], duration: Math.abs(row[i + 1]), side });
  }
  return notes;
}

// Small offline instrument for monitoring key input. Independent voices for repeated keys.
class Monitor {
  ctx?: AudioContext;
  wave?: PeriodicWave;
  enable() {
    if (typeof AudioContext === "undefined") return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.wave = this.ctx.createPeriodicWave(
        new Float32Array(10),
        Float32Array.from([0, 1, 0.65, 0.38, 0.17, 0.12, 0.08, 0.04, 0.04, 0.02]),
      );
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  }
  play(midi: number, velocity: number) {
    const c = this.ctx;
    if (!c || !this.wave) return;
    const t = c.currentTime,
      osc = c.createOscillator(),
      g = c.createGain(),
      filter = c.createBiquadFilter();
    const hz = 440 * 2 ** ((midi - 69) / 12);
    osc.frequency.value = hz;
    osc.setPeriodicWave(this.wave);
    const amplitude = 0.16 * (velocity / 127) ** 1.35;
    g.gain
      .setValueAtTime(0, t)
      .linearRampToValueAtTime(amplitude, t + 0.005)
      .setTargetAtTime(amplitude * 0.32, t + 0.012, 0.15)
      .setTargetAtTime(0.0001, t + 0.4, 1.3);
    filter.frequency.setValueAtTime(Math.min(hz * 7 + 2100, 18000), t).setTargetAtTime(hz * 1.6, t + 0.02, 0.25);
    osc.connect(filter).connect(g).connect(c.destination);
    osc.start();
    osc.stop(t + 9);
    return () => {
      const now = c.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0.00001, now, 0.04);
      osc.stop(now + 0.22);
    };
  }
  close() {
    void this.ctx?.close();
    this.ctx = undefined;
    this.wave = undefined;
  }
}
type Voice = { midi: number; side: string; off?: () => void };
type View = {
  piece: number;
  hand: Hand;
  index: number;
  active: Voice[];
  needed: number[];
  wrong: boolean;
  done: boolean;
  device: string;
  transport?: Transport;
  demo: boolean;
  audible: boolean;
  free: boolean;
  tempo: number;
};
export class Practice {
  private state: View = {
    piece: 0,
    hand: "both",
    index: 0,
    active: [],
    needed: unpack(pieces[0].rows[0]).map((n) => n.midi),
    wrong: false,
    done: false,
    device: "",
    demo: false,
    audible: true,
    free: false,
    tempo: 1,
  };
  private listeners = new Set<() => void>();
  snapshot = () => this.state;
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  private set(patch: Partial<View>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  }
  private down = new Map<string, Voice>();
  private pedals = new Set<string>();
  private sustained = new Map<string, Set<Voice>>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private monitor = new Monitor();
  input = new MidiInput(
    (bytes, id) => this.message(bytes, id),
    () => this.stop(),
    (device, transport) => this.set({ device, transport }),
  );
  get piece() {
    return pieces[this.state.piece];
  }
  get bar() {
    return Math.floor(this.piece.rows[this.state.index][0] / this.piece.bar);
  }
  get count() {
    return Math.ceil(this.piece.length / this.piece.bar);
  }
  private target(index: number, rows = this.piece.rows, hand = this.state.hand) {
    while (index < rows.length) {
      const needed = unpack(rows[index], hand).map((n) => n.midi);
      if (needed.length) return { index, needed, done: false, wrong: false };
      index++;
    }
    return { index: rows.length - 1, needed: [], done: true, wrong: false };
  }
  choose = (piece: number, hand: Hand = this.state.hand) => {
    this.stop();
    this.set({ piece, hand, free: false, ...this.target(0, pieces[piece].rows, hand) });
  };
  jump = (bar: number) => {
    this.stop();
    const tick = Math.min(this.count - 1, Math.max(0, bar)) * this.piece.bar;
    const i = this.piece.rows.findIndex((row) => row[0] >= tick);
    this.set(this.target(i < 0 ? this.piece.rows.length : i));
  };
  mode = () => {
    this.stop();
    this.set({ free: !this.state.free, ...this.target(this.state.done ? 0 : this.state.index) });
  };
  sound = () => {
    this.stop();
    this.monitor.enable();
    this.set({ audible: !this.state.audible });
  };
  tempo = (tempo: number) => {
    this.stop();
    this.set({ tempo });
  };

  connect = (kind: Transport) => {
    this.monitor.enable();
    void this.input.connect(kind);
  };
  press = (midi: number, token: string, velocity = 90, automatic = false) => {
    if (midi < 21 || midi > 108) return;
    if (!automatic && this.state.demo) this.stop();
    if (!automatic && this.state.audible) this.monitor.enable();
    this.down.get(token)?.off?.();
    const { index, free, done, needed, hand } = this.state;
    const note = free ? undefined : unpack(this.piece.rows[index], hand).find((n) => n.midi === midi);
    this.down.set(token, {
      midi,
      side: note?.side ?? (midi < 60 ? "left" : "right"),
      off: this.state.audible ? this.monitor.play(midi, velocity) : undefined,
    });
    const active = [...this.down.values()];
    if (automatic || free || done) {
      this.set({ active });
      return;
    }
    const remaining = needed.filter((n) => n !== midi);
    this.set({ active, ...(remaining.length ? { needed: remaining, wrong: !note } : this.target(index + 1)) });
  };
  release = (token: string, channel?: string) => {
    const voice = this.down.get(token);
    if (!voice) return;
    this.down.delete(token);
    if (channel && this.pedals.has(channel)) {
      const held = this.sustained.get(channel) ?? new Set<Voice>();
      held.add(voice);
      this.sustained.set(channel, held);
    } else voice.off?.();
    this.set({ active: [...this.down.values()] });
  };
  message = ([status, key, value]: Uint8Array, id: string) => {
    const channel = id + ":" + (status & 15),
      cmd = status & 240,
      token = channel + ":" + key;
    if (cmd === 144 && value > 0) this.press(key, token, value);
    if (cmd === 128 || (cmd === 144 && value === 0)) this.release(token, channel);
    if (cmd === 176 && key === 64) {
      if (value >= 64) this.pedals.add(channel);
      else {
        this.pedals.delete(channel);
        this.sustained.get(channel)?.forEach((v) => v.off?.());
        this.sustained.delete(channel);
      }
    }
    if (cmd === 176 && (key === 120 || key === 123)) this.stop();
  };
  private later(fn: () => void, ms: number) {
    const timer = setTimeout(
      () => {
        this.timers.delete(timer);
        fn();
      },
      Math.max(0, ms),
    );
    this.timers.add(timer);
  }
  demo = () => {
    if (this.state.demo) {
      this.stop();
      return;
    }
    this.stop();
    this.monitor.enable();
    const { rows, bpm } = this.piece;
    const first = this.target(this.state.done ? 0 : this.state.index);
    const scale = 60000 / bpm / 384 / this.state.tempo;
    const base = performance.now() - rows[first.index][0] * scale;
    const step = (index: number) => {
      const next = this.target(index);
      if (next.done) {
        this.set({ ...next, demo: false });
        return;
      }
      this.set({ ...next, demo: true, free: false });
      const row = rows[next.index];
      for (const { midi, duration } of unpack(row, this.state.hand)) {
        const token = "demo:" + next.index + ":" + midi;
        this.press(midi, token, 88, true);
        this.later(() => this.release(token), duration * scale * 0.96);
      }
      const after = this.target(next.index + 1);
      const tick = after.done ? this.piece.length : rows[after.index][0];
      this.later(() => step(next.index + 1), base + tick * scale - performance.now());
    };
    step(first.index);
  };
  stop = () => {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.down.forEach((v) => v.off?.());
    this.down.clear();
    this.sustained.forEach((set) => set.forEach((v) => v.off?.()));
    this.sustained.clear();
    this.pedals.clear();
    this.set({ active: [], demo: false });
  };
  dispose = () => {
    this.input.close();
    this.monitor.close();
  };
}
export const practice = (s: Academy) => s.piano ?? (s.piano = new Practice());
