import { tr } from "../../../i18n";
// A fictional courier flies in beats and grid units. The beacon transmits a;
// two independent samples can then determine the other two coefficients.
export type Signal = { a: number; h0: number; h1: number; field: number };
export const routes = [
  { title: tr("Первый контакт"), a: -1, h0: 3, h1: 10, field: 15, speed: 0 },
  { title: tr("Касание"), a: -1, h0: 4, h1: 13, field: 29, speed: 0 },
  { title: tr("Выше звёзд"), a: -1, h0: 5, h1: 12, field: 24, speed: 0.06 },
  { title: tr("Поздний сигнал"), a: -2, h0: 3, h1: 17, field: 17, speed: 0.1 },
  { title: tr("Полтакта"), a: -2, h0: 4, h1: 19, field: 34, speed: 0.15 },
];
export const freeFlight = routes.length;
export function generate(random = Math.random) {
  const peak = 4 + Math.floor(random() * 3);
  const a = random() < 0.5 ? -1 : -2;
  const h0 = 3 + Math.floor(random() * 5);
  const gap = Math.floor(random() * 5) - 1;
  return {
    title: tr("Свободный полёт"),
    a,
    h0,
    h1: h0 + a * (1 - 2 * peak),
    field: h0 - a * peak ** 2 + (gap < 0 ? 2 : a * gap ** 2),
    speed: 0.2,
  };
}
export function solve({ a, h0: c, h1, field }: Signal) {
  const b = h1 - c - a;
  const height = (t: number) => (a * t + b) * t + c;
  const peak = -b / (2 * a);
  const d = b ** 2 - 4 * a * (c - field);
  const root = (sign: number) => (-b + sign * Math.sqrt(d)) / (2 * a);
  const roots = d < 0 ? [] : d === 0 ? [peak] : [root(1), root(-1)];
  return { a, b, c, field, d, height, peak, max: height(peak), end: peak * 2, roots };
}
export type Curve = ReturnType<typeof solve>;
export type Phase =
  | "first"
  | "sweep"
  | "second"
  | "decode"
  | "disc"
  | "retune"
  | "aim"
  | "fly"
  | "hit"
  | "miss";
type Panel = "pause" | "book" | "levels";
type Route = (typeof routes)[number];
export type Snapshot = {
  index: number;
  route: Route;
  curve: Curve;
  phase: Phase;
  panel?: Panel;
  at: number;
  target: number;
  choices: number[];
  wrong?: number;
  errors: number;
  hint: boolean;
  usedHint: boolean;
  slow: boolean;
  expired: boolean;
  stars: number;
  scores: number[];
  saved: boolean;
};
type Memory = Pick<Storage, "getItem" | "setItem">;
const key = "ekza.parabola.v1";
function read(storage?: Memory) {
  let saved: unknown;
  try {
    saved = JSON.parse(storage?.getItem(key) || "[]");
  } catch {
    /* Optional local records. */
  }
  return Array.from({ length: freeFlight + 1 }, (_, i) => {
    const n = Array.isArray(saved) && saved[i];
    return Number.isInteger(n) && n >= 1 && n <= 3 ? Number(n) : 0;
  });
}
function start(index: number, scores: number[], saved: boolean): Snapshot {
  const route = routes[index] ?? generate();
  return {
    index,
    scores,
    saved,
    route,
    curve: solve(route),
    phase: "first",
    at: 0,
    target: 3,
    errors: 0,
    hint: false,
    usedHint: false,
    choices: [],
    slow: false,
    expired: false,
    stars: 0,
  };
}
function options(right: number, ...others: number[]) {
  const list = [...new Set([right, ...others])].slice(0, 3);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export function running(s: Snapshot) {
  return ["decode", "disc", "retune", "aim"].includes(s.phase);
}
export function hint(s: Snapshot) {
  const { curve: q, route: r } = s;
  if (s.phase === "decode") return "b = " + r.h1 + " − " + r.h0 + " + " + -r.a + " = " + q.b;
  if (s.phase === "disc") return "D = " + q.b ** 2 + " − " + 4 * q.a * (q.c - q.field) + " = " + q.d;
  if (s.phase === "retune") return (tr("Вершина в t =") + " ") + number(q.peak) + (tr(". Высота") + " ") + number(q.max) + ".";
  return (
    (tr("Впереди") + " ") +
    q.roots
      .filter((t) => t > s.at)
      .map((t) => "t = " + number(t))
      .join((" " + tr("или") + " ")) +
    "."
  );
}
export const number = (n: number) =>
  String(Math.round(n * 100) / 100)
    .replace("-", "−")
    .replace(".", ",");
const quadratic = (q: Curve) => (q.a === -1 ? "−" : number(q.a)) + "t² + " + q.b + "t";
export const formula = (q: Curve) => quadratic(q) + " + " + q.c;
export const equation = (q: Curve) => quadratic(q) + " − " + (q.field - q.c) + " = 0";

export class Flight {
  private state: Snapshot;
  private listeners = new Set<() => void>();
  private elapsed = 0;
  private from = 0;
  private resume: Phase = "aim";
  // Render continuously, publish only discrete changes and clock ticks.
  time = 0;
  enabled = false;
  constructor(private storage?: Memory) {
    const scores = read(storage);
    const next = scores.findIndex((n) => !n);
    this.state = start(next === -1 ? freeFlight : next, scores, !!storage);
  }
  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private update(patch: Partial<Snapshot>) {
    this.state = { ...this.state, at: this.time, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  select(index: number) {
    if (!Number.isInteger(index) || index < 0 || index > freeFlight) return;
    this.time = 0;
    this.update({ ...start(index, this.state.scores, this.state.saved), panel: undefined, wrong: undefined });
  }
  panel(panel?: Panel) {
    this.update({ panel });
  }
  slow() {
    if (!this.state.panel && this.state.route.speed && running(this.state))
      this.update({ slow: !this.state.slow });
  }
  reveal() {
    if (!this.state.panel && running(this.state)) this.update({ hint: true, usedHint: true });
  }
  scan() {
    const { phase, panel, curve: q } = this.state;
    if (panel) return;
    if (phase === "first") {
      this.elapsed = 0;
      this.update({ phase: "sweep" });
    } else if (phase === "second") {
      this.update({ phase: "decode", choices: options(q.b, q.b + q.a, q.b - q.a, q.b + 3) });
    }
  }
  answer(value: number) {
    const { phase, panel, curve: q, choices, errors, route } = this.state;
    if (panel || !choices.includes(value) || !["decode", "disc", "retune"].includes(phase)) return;
    if (value !== (phase === "decode" ? q.b : phase === "disc" ? q.d : q.max)) {
      this.update({ wrong: value, errors: errors + 1 });
      return;
    }
    const clear = { wrong: undefined, choices: [], hint: false };
    if (phase === "decode") {
      this.update({ ...clear, phase: "disc", choices: options(q.d, -q.d, q.d + 4, q.d - 4, q.d + 8) });
    } else if (phase === "disc" && q.d < 0) {
      this.update({ ...clear, phase: "retune", choices: options(q.max, q.max - 4, q.max + 1) });
    } else {
      const curve = phase === "retune" ? solve({ ...route, field: value }) : q;
      this.update({
        ...clear,
        curve,
        phase: "aim",
        target: Math.max(3, Math.floor(this.time * 2) / 2 + 0.5),
      });
    }
  }
  aim(t: number) {
    const s = this.state;
    if (s.panel || s.phase !== "aim" || !Number.isFinite(t)) return;
    this.update({ target: Math.max(0, Math.min(s.curve.end, Math.round(t * 2) / 2)) });
  }
  launch() {
    const s = this.state;
    if (s.panel || s.phase !== "aim" || s.target <= this.time) return;
    this.from = this.time;
    this.elapsed = 0;
    this.update({ phase: "fly" });
  }
  retry() {
    const s = this.state;
    if (s.panel || s.phase !== "miss") return;
    this.time = 1;
    this.update({
      phase: s.expired ? this.resume : "aim",
      expired: false,
      wrong: undefined,
      slow: !!s.route.speed,
    });
  }
  advance(delta: number) {
    const s = this.state;
    if (!this.enabled || s.panel || !(delta > 0)) return;
    const dt = Math.min(delta, 0.1);
    if (s.phase === "sweep") {
      this.elapsed += dt;
      this.time = Math.min(1, this.elapsed / 1.1);
      if (this.time === 1) return this.update({ phase: "second" });
    } else if (s.phase === "fly") {
      this.elapsed += dt;
      const duration = 0.76 + (s.target - this.from) * 0.22;
      this.time = this.from + (s.target - this.from) * Math.min(1, this.elapsed / duration);
      if (this.elapsed >= duration) {
        this.time = s.target;
        if (!s.curve.roots.includes(s.target)) return this.update({ phase: "miss", errors: s.errors + 1 });
        const stars = Math.max(1, 3 - Number(s.errors > 0) - Number(s.usedHint));
        const scores = [...s.scores];
        scores[s.index] = Math.max(stars, scores[s.index]);
        let saved = !!this.storage;
        try {
          this.storage?.setItem(key, JSON.stringify(scores));
        } catch {
          saved = false;
        }
        return this.update({ phase: "hit", stars, scores, saved });
      }
    } else if (running(s) && s.route.speed) {
      this.time += dt * s.route.speed * (s.slow ? 0.25 : 1);
      const deadline = s.curve.roots[s.curve.roots.length - 1] ?? s.curve.peak;
      if (this.time >= deadline) {
        this.time = deadline;
        this.resume = s.phase;
        return this.update({ phase: "miss", expired: true, errors: s.errors + 1 });
      }
    } else return;
    if (Math.floor(this.time * 20) !== Math.floor(s.at * 20)) this.update({});
  }
}
