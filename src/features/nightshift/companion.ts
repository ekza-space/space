import { blocked, blocks, dist, Routes, start, strike, visible, type Point } from "./layout";
import type { Bot, Nightshift } from "./session";

// The kitten takes the left flank. Check the whole corridor, not just the
// destination, so following a turn cannot cut through a container corner.
function clear(a: Point, b: Point) {
  const length = dist(a, b);
  if (length < 0.001) return true;
  const origin = { x: a.x, y: 0.4, z: a.z };
  const direction = { x: (b.x - a.x) / length, y: 0, z: (b.z - a.z) / length };
  return !blocks.some(
    (box) => strike(origin, direction, box.x, box.h / 2, box.z, box.w + 0.68, box.h, box.d + 0.68) < length,
  );
}

export class Companion {
  x = start.x - 0.85;
  z = start.z - 3.7;
  yaw = 0.26;
  stride = 0;
  pace = 0;
  flash = 0;
  mark = 0;
  target?: Bot;
  aiming = 0;
  private ready = 1.35;
  private rethink = 0;
  private threat?: Bot;
  private goal: Point = { x: this.x, z: this.z };
  private flank(s: Nightshift) {
    const { x, z } = s.p,
      dx = Math.sin(s.yaw),
      dz = -Math.cos(s.yaw);
    for (const [forward, left] of [
      [3.68, 0.89],
      [2.74, 1.4],
      [2.24, -1.4],
      [-0.4, 1.55],
      [-0.4, -1.55],
    ]) {
      const pos = { x: x + dx * forward + dz * left, z: z + dz * forward - dx * left };
      if (!blocked(pos.x, pos.z, 0.38) && clear(s.p, pos) && clear(this, pos)) return pos;
    }
    return null;
  }
  private plan(s: Nightshift, routes: Routes) {
    this.goal = this.flank(s) ?? (dist(this, s.p) > 2 ? routes.next(this) : { x: this.x, z: this.z });
    this.threat = undefined;
    const eye = { x: this.x, y: 1.04, z: this.z };
    let closest = 25;
    for (const b of s.bots) {
      if (!b.health || !b.seen) continue;
      const d = dist(this, b);
      if (d < closest && visible(eye, { x: b.x, y: 1.32, z: b.z })) {
        this.threat = b;
        closest = d;
      }
    }
  }
  step(s: Nightshift, routes: Routes, dt: number) {
    this.ready = Math.max(0, this.ready - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.mark = Math.max(0, this.mark - dt);
    if (s.elapsed < 0.85) return;
    if ((this.rethink -= dt) <= 0) {
      this.rethink = 0.12;
      this.plan(s, routes);
    }
    const before = { x: this.x, z: this.z };
    const distance = dist(this, this.goal);
    const step = Math.min(
      (dist(this, s.p) > 4.5 ? 9.5 : s.sprint ? 7.8 : 5.6) * dt,
      Math.max(0, distance - 0.09),
    );
    if (step > 0) {
      const x = this.x + ((this.goal.x - this.x) * step) / distance,
        z = this.z + ((this.goal.z - this.z) * step) / distance;
      if (!blocked(x, this.z, 0.34)) this.x = x;
      if (!blocked(this.x, z, 0.34)) this.z = z;
    }
    const moved = dist(this, before);
    this.stride += moved * 4.3;
    this.pace += (Math.min(1, moved / (dt * 3)) - this.pace) * dt * 14;
    const b = this.threat?.health ? this.threat : undefined;
    this.aiming += ((b ? 1 : 0) - this.aiming) * dt * 8;
    const yaw = b
      ? Math.atan2(b.x - this.x, b.z - this.z)
      : moved > 0.001
        ? Math.atan2(this.x - before.x, this.z - before.z)
        : Math.PI - s.yaw;
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += turn * Math.min(1, dt * 10);
    if (!b || this.ready > 0 || Math.abs(turn) > 0.12 || this.aiming < 0.9) return;
    const from = { x: this.x, y: 1.04, z: this.z },
      to = { x: b.x, y: 1.32, z: b.z };
    if (!visible(from, to)) return;
    // Cover fire interrupts one guard. It never counts as a hit or a kill for the player.
    b.wait = Math.max(b.wait, 1.85);
    this.ready = 4.6;
    this.mark = 2.6;
    this.flash = 0.14;
    this.target = b;
    return { from, to };
  }
}
