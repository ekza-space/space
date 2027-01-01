import type { PlayerPose, Vector3Tuple } from "../../engine/types";

export const activities = ["letters", "math", "memory", "patterns"] as const;
export type Activity = (typeof activities)[number];
export type LocalActivity = Exclude<Activity, "letters">;
export type Door = Activity | "hall";
export const doors: Record<Door, [number, number]> = {
  letters: [-2.8, -7.65],
  math: [2.8, -7.65],
  memory: [-7.25, -3.35],
  patterns: [7.25, -3.35],
  hall: [-7, 6],
};
export const doorIds: Door[] = [...activities, "hall"];
export const spawn: Vector3Tuple = [0, 1.28, 5.25];

export function kidsRoute(hash: string, room?: string): "hub" | Activity | { app: string } | undefined {
  if (room !== "1") return;
  if (hash === "#kids") return "hub";
  const match = /^#kids\/app\/([a-z0-9][a-z0-9-]{0,47})$/.exec(hash);
  if (match) return { app: match[1] };
  return activities.find((id) => hash === "#kids/" + id);
}

export function linkTo(door: Door) {
  return door === "hall" ? "" : "#kids/" + door;
}

export function doorAt([x, y, z]: Vector3Tuple) {
  if (y < 0 || y > 4) return;
  return doorIds.find((id) => {
    const [dx, dz] = doors[id];
    return (dx - x) ** 2 + (dz - z) ** 2 <= 1.48 ** 2;
  });
}

// Physical doors stay stable. Additional reviewed lessons open via the Kids menu.
export class KidsSession {
  position: Vector3Tuple = [...spawn];
  open: (door: Door) => void = () => {};
  private listeners = new Set<() => void>();
  private menu = false;
  private crossing = false;
  returning = false;
  snapshot = () => this.menu;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  showMenu(value: boolean) {
    this.menu = value;
    this.listeners.forEach((fn) => fn());
  }
  arrive() {
    this.position = [...spawn];
    this.crossing = false;
    this.showMenu(false);
  }
  move = ({ position }: PlayerPose) => {
    this.position = position;
    if (this.menu || this.crossing) return;
    const id = doorAt(position);
    if (id) {
      this.crossing = true;
      this.open(id);
    }
  };
}

const storage = "ekza.kids.rounds.v1";
export function medals(): Partial<Record<LocalActivity, number>> {
  try {
    const data = JSON.parse(localStorage.getItem(storage) || "{}");
    const result: Partial<Record<LocalActivity, number>> = {};
    for (const id of activities) {
      if (id !== "letters" && Number.isSafeInteger(data?.[id]) && data[id] > 0) result[id] = data[id];
    }
    return result;
  } catch {
    return {};
  }
}
export function completeRound(id: LocalActivity) {
  const values = medals();
  values[id] = Math.min(999, (values[id] ?? 0) + 1);
  try {
    localStorage.setItem(storage, JSON.stringify(values));
  } catch {
    /* Optional on shared devices. */
  }
}
