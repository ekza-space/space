import { tr } from "../../i18n";
import type { Vector3Tuple } from "../../engine/types";
import { ground, meadow, summit, type Place } from "./valley";

export const caps = [
  { name: tr("Rosecap"), color: "#ff5147" },
  { name: tr("Honeybell"), color: "#ffb125" },
  { name: tr("Moonveil"), color: "#589eff" },
  { name: tr("Sun crown"), color: "#ffe15c" },
] as const;
export const need = 3;
export const regrow = 60_000;
export const saveKey = "ekza.fablewood.v1";
type Counts = [number, number, number];
export const patches = (
  [
    [0, -1.61, 27],
    [1, 1.55, 21],
    [2, -0.9, 3],
    [0, 2, -4],
    [1, 5, -12],
    [2, 11, -17],
    [0, 21, -21],
    [2, 32, -19],
    [1, 42, -13],
    [2, 51, -1],
    [1, 48, 10],
    [0, 42, 18],
    [2, 31, 24],
    [0, 19, 24],
    [1, 10, 25],
    [2, -9, 25],
    [1, -20, 30],
    [0, -31, 33],
    [2, -38, 25],
    [1, -31, 15],
    [2, -19, 5],
    [1, -10, -2],
    [0, -15, -13],
    [2, -5, -19],
    [0, 1, -30],
    [1, -9, -37],
    [2, 9, -43],
    [0, 5, 39],
    [1, -3, 48],
    [2, -8, 54],
    [3, summit.x, summit.z],
  ] as const
).map(([kind, x, z], id) => ({ id, kind, x, z, y: ground(x, z) }));
export type Patch = (typeof patches)[number];
export const crown = patches[patches.length - 1];
const inReach = 1.95;

type Harvest = { basket: Counts; picked: number[]; crowns: number; won: boolean };
function fresh(): Harvest {
  return { basket: [0, 0, 0], picked: patches.map(() => 0), crowns: 0, won: false };
}
function read(now: number): Harvest {
  const data = JSON.parse(localStorage.getItem(saveKey) || "null");
  if (
    !data ||
    !Array.isArray(data.basket) ||
    data.basket.length !== 3 ||
    !data.basket.every((n: number) => Number.isInteger(n) && n >= 0 && n <= need) ||
    !Number.isSafeInteger(data.crowns) ||
    data.crowns < 0 ||
    !Array.isArray(data.picked)
  )
    return fresh();
  return {
    basket: data.basket,
    crowns: data.crowns,
    won: data.won === true && data.crowns > 0 && data.basket.every((n: number) => n === need),
    picked: patches.map(({ id }) => {
      const t = data.picked[id];
      return Number.isFinite(t) && t > now - regrow && t <= now ? t : 0;
    }),
  };
}

type View = Harvest & {
  guide: boolean;
  saved: boolean;
  start: Place;
  trip: number;
  sprout: number | null;
  last: { id: number; at: number; watered: boolean } | null;
};

export const full = ({ basket }: Harvest) => basket.every((n) => n === need);

export class ForestSession {
  private state: View;
  private listeners = new Set<() => void>();
  private requireExit = new Set<number>();
  private justWatered: number | null = null;
  // Movement and compass data stay outside the React render loop.
  x = meadow.x;
  z = meadow.z;
  yaw = 0;
  heading = 0;
  meters = 0;
  focus: Place | null = null;
  target: Patch | null = null;

  constructor(now = Date.now()) {
    let harvest = fresh(),
      saved = true;
    try {
      harvest = read(now);
    } catch {
      saved = false;
    }
    this.state = { ...harvest, saved, guide: false, start: meadow, trip: 0, sprout: null, last: null };
  }
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(change: Partial<View>, persist = false) {
    this.state = { ...this.state, ...change };
    if (persist) {
      const { basket, picked, crowns, won } = this.state;
      try {
        localStorage.setItem(saveKey, JSON.stringify({ basket, picked, crowns, won }));
        this.state.saved = true;
      } catch {
        this.state.saved = false;
      }
    }
    this.listeners.forEach((fn) => fn());
  }
  guide(open: boolean) {
    this.update({ guide: open });
  }
  travel(start: Place) {
    this.focus = this.target = null;
    this.x = start.x;
    this.z = start.z;
    this.yaw = 0;
    this.update({ start, trip: this.state.trip + 1, guide: false, sprout: null, last: null });
  }
  again() {
    if (!this.state.won) return;
    this.requireExit.clear();
    this.justWatered = null;
    this.update({ ...fresh(), crowns: this.state.crowns }, true);
    this.travel(meadow);
  }

  // Watering gives the demo's rapid sprout animation. Leave the patch
  // before picking it again so standing still never farms a whole basket.
  water(now = Date.now()) {
    const { sprout, picked, guide, won } = this.state;
    if (sprout === null || guide || won || now - picked[sprout] >= regrow) return;
    this.requireExit.add(sprout);
    this.justWatered = sprout;
    const next = picked.slice();
    next[sprout] = now - regrow + 900;
    this.update({ picked: next, sprout: null, last: { id: sprout, at: now, watered: true } }, true);
  }

  visit([x, y, z]: Vector3Tuple, yaw: number, now = Date.now()) {
    const state = this.state;
    if (state.guide) return;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    // The map and the return gate still work after the crown is won.
    if (state.won) return;
    const ready = full(state);
    let nearest: Patch | null = null,
      sprout: number | null = null;
    let best = Infinity;
    for (const patch of patches) {
      const { kind, id } = patch;
      const d = Math.hypot(patch.x - x, patch.z - z);
      if (d > 3.5) {
        this.requireExit.delete(id);
        if (this.justWatered === id) this.justWatered = null;
      }
      if (kind === 3 ? !ready : ready || state.basket[kind] === need) continue;
      const near = d <= 3.4 && Math.abs(y - patch.y - 1.25) < 1.95;
      if (this.justWatered === id) continue;
      if (state.picked[id] && now - state.picked[id] < regrow) {
        if (near) sprout = id;
        continue;
      }
      if (this.requireExit.has(id)) continue;
      if (near && d <= inReach) {
        this.requireExit.add(id);
        const basket: Counts = [...state.basket],
          picked = state.picked.slice();
        const won = kind === 3;
        if (kind !== 3) basket[kind]++;
        picked[id] = now;
        this.target = null;
        this.update(
          {
            basket,
            picked,
            won,
            crowns: state.crowns + Number(won),
            sprout: null,
            last: { id, at: now, watered: false },
          },
          true,
        );
        return;
      }
      if (d < best) {
        best = d;
        nearest = patch;
      }
    }
    if (sprout !== state.sprout) this.update({ sprout });
    this.target = nearest;
    if (nearest) {
      this.meters = Math.round(best);
      this.heading = Math.atan2(nearest.x - x, z - nearest.z) + yaw;
    }
  }
}
