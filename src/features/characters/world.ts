import { useSyncExternalStore } from "react";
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
export type Resident = Pick<Profile, "avatar" | "name" | "drive"> & {
  id: string;
  slot: 0 | 1 | 2;
  revision: number;
};
export type Meeting = { id: string; name: string };

let hall: Resident[] = [];
let selected: Resident | undefined;
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((listener) => listener());
}

function poll() {
  let disposed = false;
  let timer: number;
  let loading = false;
  async function refresh() {
    if (disposed || document.hidden || loading) return;
    clearTimeout(timer);
    loading = true;
    try {
      const data = await post<Resident[]>("resident/list");
      if (!disposed && JSON.stringify(data) !== JSON.stringify(hall)) {
        hall = data;
        notify();
      }
    } catch {
      // Keep the last known list during a transient disconnect. The server
      // still verifies the revision at both ends of a conversation turn.
    } finally {
      loading = false;
      if (!disposed) timer = window.setTimeout(refresh, 4000);
    }
  }
  void refresh();
  document.addEventListener("visibilitychange", refresh);
  return () => {
    disposed = true;
    clearTimeout(timer);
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
