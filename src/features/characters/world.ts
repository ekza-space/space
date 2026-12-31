import { useSyncExternalStore } from "react";
import { language, tr } from "../../i18n";
import { socialLine } from "./socialLines";
import { post } from "./api";

export type Profile = {
  avatar: "kitten" | "orbit";
  name: string;
  role: string;
  goal: string;
  style: "concise" | "expressive" | "reflective" | "storyteller";
  drive: "learn" | "lead" | "bond";
  empathy: number;
  resolve: number;
  curiosity: number;
};
export const discoveries = {
  forest: {
    action: "forest",
    tip: tr("В лесу ищи по три гриба каждого вида."),
    line: tr("Слышишь шёпот леса?"),
  },
  stage: {
    action: "piano",
    tip: tr("На рояле попробуй сыграть три соседние ноты."),
    line: tr("Слышишь рояль?"),
  },
  stars: {
    action: "planets",
    tip: tr("На планете можно обустроить свою комнату."),
    line: tr("Кто летит к планетам?"),
  },
  plaza: {
    action: "chess",
    tip: tr("В шахматном клубе можно понаблюдать за партией."),
    line: tr("Пойдём играть в шахматы?"),
  },
} as const;
type Point = [number, number];
export type Life = {
  from: Point;
  to: Point;
  start: number;
  arrival: number;
  end: number;
  look?: Point;
  activity: "explore" | "welcome" | "lead" | "meet" | "rest";
  place: keyof typeof discoveries;
  speech?: string;
};
export const powerLabel = {
  online: tr("Модель в сети"),
  busy: tr("Модель занята"),
  offline: tr("Модель офлайн"),
  off: tr("Без модели"),
  cooling: tr("Модель на паузе"),
  full: tr("Лимит героев достигнут"),
};
export type Power = {
  nodeId: string | null;
  name: string | null;
  model: string | null;
  binding: string | null;
  status: keyof typeof powerLabel;
  shared: boolean;
};
export type ResidentSummary = Pick<Profile, "avatar" | "name" | "drive"> & {
  id: string;
  power?: Power;
  slot: 0 | 1 | 2;
  revision: number;
};
export type Resident = ResidentSummary & { life: Life; discovery?: keyof typeof discoveries };
type Actor = ResidentSummary & {
  life: Life & { line?: string; sayAt?: number; sayUntil?: number };
  discovery?: keyof typeof discoveries;
};
export type Meeting = { id: string; name: string };

let hall: Resident[] = [];
let selected: Resident | undefined;
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((listener) => listener());
}

// Use monotonic time between samples. Starting a new tab cannot restart a walk.
let offset = Date.now() - performance.now();
export function hallTime() {
  return performance.now() + offset;
}

function poll() {
  let disposed = false,
    loading = false;
  let timer: number, speechTimer: number;
  function show(actors: Actor[]) {
    clearTimeout(speechTimer);
    const now = hallTime();
    let next = Infinity;
    const updated = actors.map(({ life, ...person }) => {
      const { line, sayAt, sayUntil, ...motion } = life;
      if (line && sayAt && sayUntil && now < sayUntil) {
        if (now < sayAt) next = Math.min(next, sayAt);
        else {
          next = Math.min(next, sayUntil);
          motion.speech = line === "duty" ? discoveries[life.place].line : socialLine(line, language);
        }
      }
      return { ...person, life: motion };
    });
    if (!document.hidden && Number.isFinite(next))
      speechTimer = window.setTimeout(() => show(actors), Math.max(1, next - now));
    if (JSON.stringify(updated) !== JSON.stringify(hall)) {
      hall = updated;
      notify();
    }
  }
  async function refresh() {
    if (disposed || document.hidden || loading) return;
    clearTimeout(timer);
    loading = true;
    let delay = 2000;
    try {
      const start = performance.now();
      const { actors, now } = await post<{ actors: Actor[]; now: number }>("resident/world");
      if (disposed) return;
      offset = now - (start + performance.now()) / 2;
      show(actors);
      // Start the next leg on the same frame even when peers poll out of phase.
      if (actors.length) delay = Math.min(delay, Math.max(250, actors[0].life.end - hallTime() + 30));
    } catch {
      if (!disposed) {
        clearTimeout(speechTimer);
        hall = hall.map((item) =>
          item.power?.nodeId ? { ...item, power: { ...item.power, status: "offline" } } : item
        );
        notify();
      }
    } finally {
      loading = false;
      if (!disposed) timer = window.setTimeout(refresh, delay);
    }
  }
  void refresh();
  document.addEventListener("visibilitychange", refresh);
  return () => {
    disposed = true;
    clearTimeout(timer);
    clearTimeout(speechTimer);
    document.removeEventListener("visibilitychange", refresh);
    hall = [];
    selected = undefined;
  };
}

let stop: () => void;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) stop = poll();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) stop();
  };
}

export const useResidents = () => useSyncExternalStore(subscribe, () => hall);
export const useSelected = () => useSyncExternalStore(subscribe, () => selected);
export function talkToResident(id?: string) {
  selected = hall.find((person) => person.id === id);
  notify();
}
export const driveColors = { learn: "#7ffff2", lead: "#ffb46b", bond: "#ffa3d8" } as const;
