import { normalizeAngle, SPRINT_MULTIPLIER } from "../../../engine/player/movement";
import type { Table } from "./match";

// Physical locations are independent from game IDs and the viewer's aspect ratio.
// Keep the middle of the second row open for arrivals and a clear aisle.
const slots = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
  [0, -2],
  [-1, -2],
  [1, -2],
  [0, 2],
  [-1, 2],
  [1, 2],
  ...[0, -1, 1, -2, 2].flatMap((row) => [
    [-2, row],
    [2, row],
  ]),
].map(([col, row], slot) => ({ slot, x: col * 4.25, z: row * 3.85 }));
export type Desk = (typeof slots)[number] & { table?: Table };

export function layout(tables: Table[], limit: number) {
  const occupied = new Map(tables.map((t, i) => [t.slot ?? i, t]));
  const last = Math.max(0, ...occupied.keys());
  const required = Math.max(last + 1, tables.length + 1);
  const count = Math.min(limit, [3, 8, 14, 24].find((n) => n >= required) ?? slots.length);
  const desks: Desk[] = slots.slice(0, count).map((p) => ({ ...p, table: occupied.get(p.slot) }));
  // Leave enough room to walk behind the outer chairs.
  const scale = Math.max(
    1.46,
    ...desks.map((p) => Math.hypot((Math.abs(p.x) + 2.2) / 5.65, (Math.abs(p.z) + 1.9) / 4.05)),
  );
  return { desks, scale };
}

export class ClubFloor {
  plan = layout([], 3);
  x = 0;
  z = 3.45;
  yaw = Math.PI;
  lean = 0;
  az = 0;
  keys = new Set<string>();
  stick = { x: 0, z: 0 };
  reset = () => {
    this.keys.clear();
    this.stick.x = this.stick.z = 0;
  };
  step(dt: number, visitors: ReadonlyArray<{ position: number[] }> = []) {
    const pressed = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
    const x = pressed("KeyD", "ArrowRight") - pressed("KeyA", "ArrowLeft") + this.stick.x;
    const z = pressed("KeyS", "ArrowDown") - pressed("KeyW", "ArrowUp") + this.stick.z;
    const sprint = pressed("ShiftLeft", "ShiftRight") || Math.hypot(this.stick.x, this.stick.z) > 0.91;
    const distance =
      (Math.min(dt, 0.08) * 2.8 * (sprint ? SPRINT_MULTIPLIER : 1)) / Math.max(1, Math.hypot(x, z));
    const dx = (Math.cos(this.az) * x + Math.sin(this.az) * z) * distance;
    const dz = (Math.cos(this.az) * z - Math.sin(this.az) * x) * distance;
    const prevX = this.x,
      prevZ = this.z;
    this.x += dx;
    this.z += dz;
    // Separate arrivals without letting a stationary crowd block the aisle.
    for (const {
      position: [px, , pz],
    } of visitors) {
      const vx = this.x - px,
        vz = this.z - pz;
      const d = Math.hypot(vx, vz);
      if (d < 0.87) {
        const push = Math.min(Math.max(0, 0.87 - d), Math.min(dt, 0.08) * 1.6);
        this.x += d > 0.01 ? (push * vx) / d : push;
        this.z += d > 0.01 ? (push * vz) / d : 0;
      }
    }
    const { scale, desks } = this.plan;
    const edge = Math.hypot(this.x / (5.65 * scale), (this.z - 0.35) / (4.05 * scale));
    if (edge > 1) {
      this.x /= edge;
      this.z = 0.35 + (this.z - 0.35) / edge;
    }
    // A capsule around the board and both chairs lets people slide past the ends.
    let nearest = Infinity;
    for (const desk of desks) {
      const vx = this.x - desk.x - Math.max(-0.49, Math.min(0.49, this.x - desk.x));
      const vz = this.z - desk.z;
      const d = Math.hypot(vx, vz);
      nearest = Math.min(nearest, d);
      if (d < 1.3) {
        this.x += vx * (1.3 / (d || 1) - 1);
        this.z += d ? vz * (1.3 / d - 1) : 1.3;
      }
    }
    this.lean = Math.max(0, Math.min(1, (2.65 - nearest) / 1.35));
    if (!dx && !dz) return "idle";
    this.yaw = normalizeAngle(
      this.yaw + normalizeAngle(Math.atan2(dx, dz) - this.yaw) * (1 - Math.exp(-16 * dt)),
    );
    return Math.hypot(this.x - prevX, this.z - prevZ) < 0.0001 ? "idle" : sprint ? "run" : "walk";
  }
  cameraOffset(distance: number) {
    // Intersect the horizontal camera ray with the inside of the oval balustrade.
    const rx = 6.38 * this.plan.scale,
      rz = 4.73 * this.plan.scale;
    const dx = Math.sin(this.az) / rx,
      dz = Math.cos(this.az) / rz;
    const x = this.x / rx,
      z = (this.z - 0.35 * this.plan.scale) / rz;
    const a = dx * dx + dz * dz,
      b = dx * x + dz * z;
    return Math.min(distance, (Math.sqrt(Math.max(0, b * b + a * (1 - x * x - z * z))) - b) / a);
  }
  nearest() {
    let best = 2.34,
      slot: number | undefined;
    for (const p of this.plan.desks) {
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      if (d < best) {
        best = d;
        slot = p.slot;
      }
    }
    return slot;
  }
}
