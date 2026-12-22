import layout from "./layout.json";
import type { Vector3Tuple } from "../../engine/types";
import { resolveLinkUrl } from "../scenes/portal";

export type Gate = keyof typeof layout.gates;
type Destination =
  | { kind: "scene"; hash: string }
  | { kind: "release"; game: string }
  | { kind: "servers" };
type Entry = { title: string; detail: string; tint: string; target: Destination };

// Only the host interprets these destinations. The model never supplies an
// executable URL and a game does not need to know about the lobby.
export const routes: Record<Gate, Entry> = {
  Origin:   { title: "Orbit Isles", detail: "Build a world", tint: "#77ffdf", target: { kind: "scene", hash: "#world=1" } },
  Forest:   { title: "Pine Run", detail: "Collect the stars", tint: "#a9fa97", target: { kind: "scene", hash: "#run=pines" } },
  Dunes:    { title: "Sandbox", detail: "Start on a blank island", tint: "#ffd288", target: { kind: "scene", hash: "#world=3" } },
  Stellar:  { title: "Computronium", detail: "Puzzle · walk on for Sunset Rise", tint: "#c6b9ff", target: { kind: "release", game: "computronium" } },
  Relay:    { title: "Servers", detail: "Join friends · walk on for Ice Run", tint: "#81dfff", target: { kind: "servers" } },
  Amethyst: { title: "Petal Peaks", detail: "Build in the mountains", tint: "#ffbef9", target: { kind: "scene", hash: "#world=2" } },
  Reef:     { title: "Sky Trail", detail: "Build a trail", tint: "#8dfff7", target: { kind: "scene", hash: "#build" } },
  Horizon:  { title: "Sunset Rise", detail: "Jump between terraces", tint: "#ffb589", target: { kind: "scene", hash: "#run=sunset" } },
  Lagoon:   { title: "Ice Run", detail: "Follow the crystal path", tint: "#adf5ff", target: { kind: "scene", hash: "#run=ice" } },
};

export const gates = Object.keys(routes) as Gate[];
export const sensors = layout.gates;
export const lobby: Vector3Tuple = [layout.spawn[0], layout.spawn[1] + 1.27, layout.spawn[2]];

export function locateGate([x, y, z]: Vector3Tuple) {
  let near: Gate | null = null;
  let distance = Infinity;
  for (const id of gates) {
    const { center, halfExtents: half, forward: f, kind } = sensors[id];
    const dx = x - center[0], dz = z - center[2];
    const along = dx * f[0] + dz * f[2], across = Math.abs(dx * f[2] - dz * f[0]);
    if (Math.abs(y - center[1]) > half[1] + 1.25) continue;
    if (across <= half[0] && Math.abs(along) <= half[2]) {
      // Stellar and Relay share a bridge with portals further along it.
      const automatic = kind === "destination" || id === "Origin" || id === "Amethyst" || id === "Reef";
      return { near: id, enter: automatic ? id : null };
    }
    const range = Math.hypot(dx, dz);
    if (range < distance && (id === "Origin" ? range < 21 && across < 5.8 : range < 18)) {
      near = id;
      distance = range;
    }
  }
  return { near, enter: null };
}

export function approach(id: Gate) {
  const { center, forward, kind } = sensors[id];
  const offset = kind === "transit" ? 16 : 12;
  const spawn: Vector3Tuple = [center[0] - forward[0] * offset, 1.27, center[2] - forward[2] * offset];
  return { spawn, yaw: Math.atan2(-forward[0], -forward[2]) };
}

// Independent HTTPS clients open in their own origin after a visible confirmation.
// Never connect a wallet, room socket or Ekza account to an invitation's host.
export function invitation(input: string, origin: string) {
  const text = input.trim();
  if (/^#?[1-9]\d{0,6}$/.test(text)) return { kind: "room" as const, room: text.replace("#", "") };
  if (!/^https:\/\//i.test(text)) return null;
  const url = resolveLinkUrl(text);
  if (!url || url.protocol !== "https:") return null;
  if (url.origin === origin || url.origin === "https://space.ekza.io") {
    const match = /^\/(?:space|s)\/([1-9]\d{0,6})\/?$/.exec(url.pathname);
    if (!match) return null;
    const hash = /^#(?:world=[123](?:\.[\w-]+)?|trail=[\w-]+|build)$/.test(url.hash) ? url.hash : "";
    if (url.hash && !hash) return null;
    return { kind: "room" as const, room: match[1], hash };
  }
  return { kind: "external" as const, url };
}

type View = { map: boolean; first: boolean; near: Gate | null; preview: Gate | null; revision: number };
export class HallSession {
  private state: View = { map: false, first: false, near: "Origin", preview: null, revision: 0 };
  private listeners = new Set<() => void>();
  position = lobby;
  private inside: Gate | null = null;
  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  private patch(changes: Partial<View>) {
    this.state = { ...this.state, ...changes };
    for (const fn of this.listeners) fn();
  }
  map(map: boolean) { this.patch({ map }); }
  camera() { this.patch({ first: !this.state.first }); }
  go(preview: Gate | null) {
    this.position = preview ? approach(preview).spawn : lobby;
    this.inside = null;
    this.patch({ map: false, preview, near: preview ?? "Origin", revision: this.state.revision + 1 });
  }
  move(position: Vector3Tuple) {
    this.position = position;
    const { near, enter } = locateGate(position);
    if (near !== this.state.near) this.patch({ near });
    const changed = this.inside !== enter;
    this.inside = enter;
    return changed ? enter : null;
  }
}
