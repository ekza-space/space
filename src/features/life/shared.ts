import type { Vector3Tuple } from "../../engine/types";
import type { RealtimeSocket } from "../../realtime/protocol";
import { depth, width, type Point, type Tool } from "./model";
import { Life } from "./session";

export const lifeRoom = "1/academy/life";
export const cellSize = 0.53;
export const seeds = ["glider", "ship", "pulsar", "pentomino", "gun"] as const;
export type Seed = (typeof seeds)[number];
export type Placement = { tool: Seed; x: number; z: number; turns: number };
type Drop = Omit<Placement, "turns"> & { by: string };
export type Frame = { cells: string; generation: number; drops: Drop[] };

// Matches realtime/life.rs. A frame is independently decodable, including
// the visible age and trails. A reconnect doesn't depend on missing deltas.
export function decodeField(data: string): Int16Array | null {
  if (typeof data !== "string" || data.length > width * depth * 2) return null;
  let bytes: string;
  try {
    bytes = atob(data);
  } catch {
    return null;
  }
  const cells = new Int16Array(width * depth);
  let cursor = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (cursor >= cells.length) return null;
    const value = bytes.charCodeAt(i);
    if (!value) {
      const length = bytes.charCodeAt(++i);
      if (!length) return null;
      cursor += length;
    } else cells[cursor++] = value >= 248 ? value - 256 : value;
  }
  return cursor === cells.length ? cells : null;
}

export function cellAt(x: number, z: number): Point | null {
  const col = Math.floor(x / cellSize + width / 2),
    row = Math.floor(z / cellSize + depth / 2);
  return col >= 0 && col < width && row >= 0 && row < depth ? [col, row] : null;
}

export class Terrace extends Life {
  private socket?: RealtimeSocket;
  private arrived = false;
  spawn: Vector3Tuple = [0, 1.9, (depth * cellSize) / 2 + 2.2];

  // Resolve once from the arrival roster. Later joins and reconnects should
  // never move a visitor who's already walking through the field.
  arrive = (peers: (Vector3Tuple | undefined)[]) => {
    if (this.arrived) return;
    this.arrived = true;
    const slots = [0, -2.9, 2.9, -5.8, 5.8, -8.7, 8.7, -11.6, 11.6, -14.5, 14.5];
    const z = this.spawn[2];
    const first = peers.length % slots.length;
    for (let i = 0; i < slots.length; i++) {
      const x = slots[(first + i) % slots.length];
      if (peers.every((p) => !p || Math.hypot(p[0] - x, p[2] - z) > 2.35)) {
        if (x !== 0) {
          this.spawn = [x, 1.9, z];
          this.notify();
        }
        return;
      }
    }
    this.spawn = [(Math.random() - 0.5) * width * cellSize, 1.9, z - 2.8];
    this.notify();
  };
  ready = false;
  typing = false;
  target: Point = [32, 43];
  recent: Drop[] = [];
  private lastDrop = 0;
  private lastFrame = 0;

  // There is no client-side step in a shared world, even while offline.
  override tick() {}
  setTyping(value: boolean) {
    this.typing = value;
    this.notify();
  }
  override choose(tool: Tool, turns = 0) {
    if (tool === "pen" || tool === "erase") return;
    super.choose(tool, turns);
  }
  place(point: Point) {
    if (!this.socket?.connected || !this.ready || this.typing || this.help) return;
    const [x, z] = point;
    this.socket.emit("life place", { tool: this.tool as Seed, turns: this.turns, x, z });
  }
  private frame = (data: Frame) => {
    if (!Number.isSafeInteger(data?.generation) || data.generation < 0 || !Array.isArray(data.drops)) return;
    const cells = decodeField(data.cells);
    if (!cells) return;
    this.field.cells.set(cells);
    this.field.generation = data.generation;
    this.field.population = cells.reduce((n, a) => n + Number(a > 0), 0);
    this.ready = true;
    this.lastFrame = performance.now();
    if (data.drops.length) {
      this.drops = data.drops.map(({ x, z }) => [x, z]);
      this.recent = [...this.recent, ...data.drops].slice(-3);
      this.lastDrop = this.lastFrame;
    } else if (this.lastFrame - this.lastDrop > 3000) this.recent = [];
    this.notify();
  };
  connect(socket: RealtimeSocket) {
    this.socket = socket;
    socket.on("life frame", this.frame);
    const timer = setInterval(() => {
      if (this.ready && performance.now() - this.lastFrame > 3500) {
        this.ready = false;
        this.notify();
      }
    }, 1000);
    return () => {
      clearInterval(timer);
      socket.off("life frame", this.frame);
      this.socket = undefined;
      this.ready = false;
      this.recent = [];
      this.notify();
    };
  }
}
