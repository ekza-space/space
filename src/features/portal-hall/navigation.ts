import { tr } from "../../i18n";
import { catalog, gameLink, type GameId } from "../arcade/catalog";
import { gamesByGate } from "./games";
import layout from "./layout.json";
import type { Vector3Tuple } from "../../engine/types";
import { islands, isIslandGate } from "./islands";

export const sensors = {
  ...islands,
  ...layout.gates,
  // The straight bridge behind the arrival point ends on an unused round pad.
  Nightshift: { center: [0, 1.2, 58], forward: [0, 0, 1], halfExtents: [2.45, 1.45, 0.85], kind: "destination" },
};
export type Gate = keyof typeof sensors;
export type ArcadeGate = Exclude<keyof typeof layout.gates, "Origin"> | "Isles";
type Destination =
  | { kind: "scene"; hash: string }
  | { kind: "release"; game: string }
  | { kind: "arcade"; game: GameId }
  | { kind: "random" }
  | { kind: "isles" }
  | { kind: "servers" };
type Entry = { title: string; detail: string; tint: string; target: Destination };

function arcade(gate: ArcadeGate, detail: string): Entry {
  const game = gamesByGate[gate];
  const { name, accent } = catalog[game];
  return { title: name, detail, tint: accent, target: { kind: "arcade", game } };
}

// Only the host interprets these destinations. The model never supplies an
// executable URL and a game does not need to know about the lobby.
export const routes: Record<Gate, Entry> = {
  Agora: { title: "Agora", detail: tr("Философия · Оракул"), tint: "#ffd891", target: { kind: "scene", hash: "#agora" } },
  Math: { title: tr("Math studio"), detail: tr("Simple Math · Calculus"), tint: "#74ffe0", target: { kind: "scene", hash: "#academy" } },
  Chess: { title: tr("Chess club"), detail: tr("Play or watch live"), tint: "#dfbcff", target: { kind: "scene", hash: "#club" } },
  Piano: { title: tr("Grand piano"), detail: tr("Vibe Piano · Bach"), tint: "#ffce80", target: { kind: "scene", hash: "#piano" } },
  Nightshift: { title: tr("Nightshift"), detail: tr("Pier 09 · Solo / 2v2"), tint: "#ffbf5c", target: { kind: "scene", hash: "#nightshift" } },
  Origin:   { title: "Random World", detail: tr("Enter a random world"), tint: "#bff5ff", target: { kind: "random" } },
  Isles:    { title: tr("Orbit Isles"), detail: tr("Build solo or together"), tint: "#77ffdf", target: { kind: "isles" } },
  Forest:   { title: tr("Fablewood"), detail: tr("Gather magic mushrooms"), tint: "#a9fa97", target: { kind: "scene", hash: "#forest" } },
  Dunes:    arcade("Dunes", tr("Push relics onto golden seals")),
  Stellar:  { title: tr("Computronium"), detail: tr("Puzzle · walk on for Sunset Rise"), tint: "#c6b9ff", target: { kind: "release", game: "computronium" } },
  Relay:    { title: tr("Servers"), detail: tr("Join friends · walk on for Ice Run"), tint: "#81dfff", target: { kind: "servers" } },
  Amethyst: arcade("Amethyst", tr("Bloom all nine flowers")),
  Reef:     { title: tr("Sky Trail"), detail: tr("Build a trail"), tint: "#8dfff7", target: { kind: "scene", hash: "#build" } },
  Horizon:  { title: tr("Sunset Rise"), detail: tr("Jump between terraces"), tint: "#ffb589", target: { kind: "scene", hash: "#run=sunset" } },
  Lagoon:   { title: tr("Ice Run"), detail: tr("Follow the crystal path"), tint: "#adf5ff", target: { kind: "scene", hash: "#run=ice" } },
};

export const gates = Object.keys(routes) as Gate[];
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
  const offset = isIslandGate(id) ? 8.95 : kind === "transit" ? 16 : 12;
  const spawn: Vector3Tuple = [center[0] - forward[0] * offset, 1.27, center[2] - forward[2] * offset];
  return { spawn, yaw: Math.atan2(-forward[0], -forward[2]) };
}

// The server serializes arrivals. Reserve space for earlier guests even
// while their first pose is still in flight. Stay on the narrow bridge.
export function arrivalPoint(peers: (Vector3Tuple | undefined)[]): Vector3Tuple {
  if (!peers.length) return lobby;
  const slots = [0, 1.55, -1.55];
  const count = slots.length * 9;
  for (let i = 0; i < count; i++) {
    const slot = (peers.length + i) % count;
    const x = lobby[0] + slots[slot % slots.length];
    const z = lobby[2] - Math.floor(slot / slots.length) * 1.6;
    if (!peers.some(p => p && (p[0] - x) ** 2 + (p[2] - z) ** 2 < 1.4 ** 2)) {
      return [x, lobby[1], z];
    }
  }
  return lobby;
}

// Only internal destinations that open immediately. The picker, the server
// list and remotely fetched releases are never opened by the Random World portal.
const worlds = gates.flatMap(id => {
  const target = routes[id].target;
  if (target.kind === "scene") return [{ id, hash: target.hash }];
  if (target.kind === "arcade") return [{ id, hash: gameLink(target.game) }];
  if (target.kind === "isles") return [{ id, hash: "#world=1" }];
  return [];
});
export function randomWorld(previous?: string, roll = Math.random()) {
  const choices = worlds.filter(world => world.hash !== previous);
  return choices[Math.floor(roll * choices.length)];
}

const lastWorldKey = "ekza.hall.last-magic";
let lastMagic: string | undefined;
const discoveryKey = "ekza.hall.explored.v1";
function discovered(): Gate[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(discoveryKey) || "[]");
    if (Array.isArray(data)) return gates.filter(id => data.includes(id));
  } catch { /* Storage is optional. */ }
  return [];
}

type View = { explored: Gate[]; map: boolean; first: boolean; near: Gate | null; preview: Gate | null; revision: number };
export class HallSession {
  private state: View = { explored: discovered(), map: false, first: false, near: "Origin", preview: null, revision: 0 };
  private listeners = new Set<() => void>();
  private arrival?: Vector3Tuple;
  // Run once per visit. A roster update or reconnect must never move a
  // walking player, close their map, or interrupt a teleport to a portal.
  arrive(peers: (Vector3Tuple | undefined)[]) {
    if (this.arrival) return;
    this.arrival = arrivalPoint(peers);
    if (this.arrival === lobby || this.state.revision ||
        Math.hypot(this.position[0] - lobby[0], this.position[2] - lobby[2]) > 0.25) return;
    this.spawn = this.position = this.arrival;
    this.patch({ revision: this.state.revision + 1 });
  }
  spawn = lobby;
  yaw = 0;
  position = lobby;
  enter: (id: Gate) => void = () => {};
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
  discover(id: Gate) {
    if (this.state.explored.includes(id)) return;
    const explored = [...this.state.explored, id];
    this.patch({ explored });
    try { localStorage.setItem(discoveryKey, JSON.stringify(explored)); }
    catch { /* Browsing with disabled storage still works. */ }
  }
  magic() {
    try { lastMagic ??= sessionStorage.getItem(lastWorldKey) ?? undefined; } catch { /* optional */ }
    const world = randomWorld(lastMagic);
    lastMagic = world.hash;
    this.discover("Origin");
    this.discover(world.id);
    try { sessionStorage.setItem(lastWorldKey, world.hash); } catch { /* optional */ }
    return world.hash;
  }
  surprise() {
    const fresh = gates.filter(g => !this.state.explored.includes(g));
    const alternatives = fresh.filter(g => g !== this.state.near);
    const choices = alternatives.length ? alternatives : fresh.length ? fresh : gates.filter(g => g !== this.state.near);
    this.go(choices[Math.floor(Math.random() * choices.length)]);
  }
  go(preview: Gate | null) {
    const arrival = preview ? approach(preview) : { spawn: this.arrival ?? lobby, yaw: 0 };
    this.spawn = this.position = arrival.spawn;
    this.yaw = arrival.yaw;
    if (preview) this.discover(preview);
    this.inside = null;
    this.patch({ map: false, preview, near: preview ?? "Origin", revision: this.state.revision + 1 });
  }
  move(position: Vector3Tuple) {
    const previous = this.position;
    this.position = position;
    const { near, enter } = locateGate(position);
    if (near !== this.state.near) this.patch({ near });
    const inside = this.inside;
    this.inside = enter;
    if (enter || inside) return inside === enter ? null : enter;

    // On a slow frame a single step may span the whole trigger. Only
    // sweep walking distances, never teleports or recovery after a fall.
    const dx = position[0]-previous[0], dz = position[2]-previous[2];
    const distance = Math.hypot(dx, dz);
    if (distance > 1.3 && distance <= 6 && Math.abs(position[1]-previous[1]) <= 3) {
      const steps = Math.ceil(distance);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const hit = locateGate([previous[0]+t*dx, previous[1]+t*(position[1]-previous[1]), previous[2]+t*dz]);
        if (hit.enter) return hit.enter;
      }
    }
    return null;
  }
}

// The orthographic camera and HTML hit targets use the same metres-to-pixels scale.
export function overhead(width: number, height: number) {
  const wide = width / height > 1.35;
  const zoom = Math.max(
    1,
    wide
      ? Math.min((width - 64) / 146, (height - 145) / 86)
      : Math.min((width - 110) / 75, (height - 164) / 126),
  );
  const cx = width / 2,
    cy = height / 2;
  const project = ([x, , z]: number[]) => ({
    left: cx + zoom * (wide ? z + 7 : x),
    top: cy + zoom * (wide ? -x : z + 7),
  });

  // One row per side of the hall (a column in portrait). Keep each label
  // near its own island while reserving enough room for every touch target.
  const pins = {} as Record<Gate, ReturnType<typeof project>>;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));
  for (const sign of [-1, 1]) {
    const row = gates
      .filter(id => sensors[id].center[0] * sign > 0)
      .sort((a, b) => sensors[a].center[2] - sensors[b].center[2]);
    const gap = wide ? Math.min(163, (width - 10) / row.length) : 49;
    const min = wide ? gap / 2 + 5 : 99;
    const max = wide ? width - min : height - 141;
    let last = min - gap;
    row.forEach((id, i) => {
      const pt = project(sensors[id].center);
      last = clamp(wide ? pt.left : pt.top, last + gap, max - gap * (row.length - 1 - i));
      const distance = wide
        ? clamp(Math.abs(pt.top - cy), 52, cy - 88)
        : clamp(Math.abs(pt.left - cx), Math.min(158, cx - 55), cx - (width < 560 ? 55 : 82));
      pins[id] = wide ? { left: last, top: cy - sign * distance } : { left: cx + sign * distance, top: last };
    });
  }
  const agora = project(sensors.Agora.center);
  pins.Agora = wide ? { left: Math.max(75, agora.left), top: cy } : { left: cx, top: Math.max(105, agora.top) };
  pins.Origin = project(sensors.Origin.center);
  const pier = project(sensors.Nightshift.center);
  pins.Nightshift = wide
    ? { left: Math.min(width - (width < 980 ? 57 : 78), pier.left), top: cy }
    : { left: cx, top: Math.min(height - 95, pier.top) };
  return { wide, zoom, project, pins };
}
