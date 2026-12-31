import { tr } from "../../i18n";
import { Companion } from "./companion";
import {
  blocked,
  blocks,
  dist,
  freePath,
  nests,
  relay,
  Routes,
  start,
  strike,
  visible,
  type XYZ,
  type Point,
} from "./layout";

export const gear = [
  { name: "AK-47", type: tr("Automatic"), mag: 30, reserve: 90, cooldown: 0.102, reload: 1.7, damage: 35 },
  { name: "AWP", type: tr("Bolt action"), mag: 5, reserve: 20, cooldown: 1.16, reload: 2.35, damage: 118 },
] as const;
export type Weapon = 0 | 1;
export type Mode = "briefing" | "live" | "paused" | "lost" | "won";
export const roundSeconds = 105;
export const distanceToWin = 2.75;
const clamp = (v: number, l: number, h: number) => Math.min(h, Math.max(l, v));
function squad() {
  return nests.map(([x, z], i) => ({
    x,
    z,
    index: i,
    y: 1.64,
    friend: false,
    health: 100,
    yaw: Math.PI,
    wait: 1.6 + i * 0.35,
    flash: 0,
    hurt: 0,
    down: 0,
    stride: 0,
    seen: false,
    moving: false,
  }));
}
export type Bot = ReturnType<typeof squad>[number];
export type Effect = {
  kind: "spark" | "shot" | "incoming" | "blast" | "hit" | "support";
  p: XYZ;
  end?: XYZ;
  life: number;
  ttl: number;
};
type Bomb = XYZ & { vx: number; vy: number; vz: number; fuse: number };
export type Cue = "automatic" | "sniper" | "reload" | "blast" | "hostile" | "support";
export function forward(yaw: number, pitch: number) {
  const c = Math.cos(pitch);
  return { x: Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
}
function offset(o: XYZ, v: XYZ, d: number): XYZ {
  return { x: o.x + v.x * d, y: o.y + v.y * d, z: o.z + v.z * d };
}
export function slide(p: Point, x: number, z: number) {
  if (!blocked(p.x + x, p.z, 0.36)) p.x += x;
  if (!blocked(p.x, p.z + z, 0.36)) p.z += z;
}

export class Nightshift {
  online?: import("./squads/session").Squads;
  mode: Mode = "briefing";
  p: XYZ = { ...start, y: 1.64 };
  yaw = 0;
  pitch = -0.018;
  elapsed = 0;
  health = 100;
  capture = 0;
  wonByLink = false;
  bots = squad();
  kitten = new Companion();
  greetings = 0;
  effects: Effect[] = [];
  bombs: Bomb[] = [];
  active: Weapon = 0;
  grenades = 2;
  mag: number[] = gear.map((g) => g.mag);
  reserve: number[] = gear.map((g) => g.reserve);
  cooldown = 0;
  reload = 0;
  swap = 0;
  throwing = 0;
  flash = 0;
  hit = 0;
  hurt = 0;
  hurtYaw = 0;
  headshot = false;
  kick = 0;
  stride = 0;
  moving = 0;
  lift = 0;
  aiming = false;
  trigger = false;
  sprint = false;
  walk = 0;
  strafe = 0;
  shots = 0;
  hits = 0;
  lastKill = "";
  killTime = 0;
  sound = true;
  cue?: (s: Cue) => void;
  private routes = new Routes();
  private version = 0;
  private timeToDraw = 0;
  private listeners = new Set<() => void>();
  private randomState = 73;
  private random() {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.version;
  update() {
    this.version++;
    for (const f of this.listeners) f();
  }
  get kills() {
    return this.bots.filter((b) => b.health <= 0).length;
  }
  get weapon() {
    return gear[this.active];
  }
  get zoom() {
    return this.aiming && this.active === 1 && this.reload <= 0 && this.throwing <= 0 && this.swap <= 0;
  }
  reset() {
    this.online = undefined;
    const round = new Nightshift();
    // Views retain this session and its listeners through a restart.
    const { listeners, version, cue, sound, subscribe, snapshot } = this;
    Object.assign(this, round, { listeners, version, cue, sound, subscribe, snapshot });
  }
  start() {
    if (!this.online && this.mode !== "paused") this.reset();
    this.mode = "live";
    this.update();
  }
  release() {
    this.trigger = this.aiming = this.sprint = false;
    this.walk = this.strafe = 0;
  }
  pause() {
    this.release();
    if (this.mode === "live") {
      this.mode = "paused";
      this.update();
    }
  }
  look(dx: number, dy: number) {
    if (this.mode !== "live") return;
    const k = this.zoom ? 0.24 : this.aiming ? 0.63 : 1;
    this.yaw += dx * k;
    this.pitch = clamp(this.pitch - dy * k, -1.25, 1.25);
  }
  jump() {
    if (this.online) return this.online.request("jump");
    if (this.mode === "live" && this.p.y <= 1.642) this.lift = 4.8;
  }
  select(n: Weapon) {
    if (this.online) return this.online.select(n);
    if (this.mode !== "live" || n === this.active || this.throwing > 0) return;
    this.active = n;
    this.aiming = false;
    this.reload = 0;
    this.swap = 0.26;
    this.cooldown = Math.max(0.26, this.cooldown);
    this.update();
  }
  load() {
    if (this.online) return this.online.request("load");
    if (
      this.mode !== "live" ||
      this.reload > 0 ||
      this.throwing > 0 ||
      this.mag[this.active] === this.weapon.mag ||
      !this.reserve[this.active]
    )
      return;
    this.aiming = false;
    this.reload = this.weapon.reload;
    this.play("reload");
    this.update();
  }
  private play(s: Cue) {
    if (this.sound) this.cue?.(s);
  }
  toss() {
    if (this.online) return this.online.request("toss");
    if (this.mode !== "live" || this.grenades === 0 || this.throwing > 0 || this.reload > 0 || this.swap > 0)
      return;
    this.grenades--;
    this.throwing = 0.68;
    this.aiming = false;
    const v = forward(this.yaw, this.pitch + 0.21);
    this.bombs.push({ ...this.p, vx: v.x * 14, vy: v.y * 14 + 1.55, vz: v.z * 14, fuse: 1.68 });
    this.update();
  }
  private fx(kind: Effect["kind"], p: XYZ, ttl: number, end?: XYZ) {
    this.effects.push({ kind, p, end, ttl, life: ttl });
  }
  private harm(bot: Bot, damage: number, reason: string) {
    bot.health = Math.max(0, bot.health - damage);
    bot.hurt = 0.13;
    bot.seen = true;
    this.hit = 0.165;
    this.headshot = reason === "Headshot";
    if (bot.health === 0) {
      this.killTime = 1.45;
      this.lastKill = reason;
    }
  }
  private hurtPlayer(damage: number, from: Point) {
    this.health = Math.max(0, this.health - damage);
    this.hurt = 0.35;
    this.hurtYaw = Math.atan2(from.x - this.p.x, this.p.z - from.z);
  }
  fire() {
    if (this.online) return this.online.request("fire");
    if (this.mode !== "live" || this.cooldown > 0 || this.reload > 0 || this.throwing > 0 || this.swap > 0) return;
    if (this.mag[this.active] === 0) {
      this.load();
      return;
    }
    this.mag[this.active]--;
    this.shots++;
    this.play(this.active ? "sniper" : "automatic");
    const spread = (this.aiming ? 0.0007 : this.active ? 0.016 : 0.0025) + this.kick * 0.006 + this.moving * 0.006;
    const ray = forward(this.yaw + (this.random() - 0.5) * spread, this.pitch + (this.random() - 0.5) * spread);
    let nearest = freePath(this.p, ray),
      target: Bot | undefined,
      head = false;
    for (const b of this.bots) {
      if (!b.health) continue;
      const skull = strike(this.p, ray, b.x, 1.68, b.z, 0.42, 0.42, 0.43);
      const torso = strike(this.p, ray, b.x, 0.74, b.z, 0.76, 1.48, 0.53);
      if (Math.min(skull, torso) < nearest) {
        nearest = Math.min(skull, torso);
        target = b;
        head = skull < torso;
      }
    }
    const point = offset(this.p, ray, nearest);
    if (target) {
      this.hits++;
      this.harm(target, head ? 120 : this.weapon.damage, head ? tr("Headshot") : this.weapon.name);
    }
    if (nearest < 90) this.fx(target ? "hit" : "spark", point, 0.22);
    const origin = offset(this.p, ray, 0.85);
    origin.x += 0.18 * Math.cos(this.yaw);
    origin.z += 0.18 * Math.sin(this.yaw);
    origin.y -= 0.16;
    this.fx("shot", origin, 0.065, point);
    this.cooldown = this.weapon.cooldown;
    this.flash = 0.065;
    this.kick = Math.min(2, this.kick + (this.active ? 1.4 : 0.54));
    this.pitch = Math.min(1.25, this.pitch + (this.active ? 0.038 : this.aiming ? 0.003 : 0.006));
    this.update();
  }
  private blast(g: Bomb) {
    this.play("blast");
    this.fx("blast", { ...g }, 0.68);
    const damage = (at: Point) => {
      const d = dist(at, g);
      return d < 6.7 && visible(g, { x: at.x, z: at.z, y: 1.15 }) ? Math.round(Math.min(145, (6.7 - d) * 36)) : 0;
    };
    for (const b of this.bots) {
      if (!b.health) continue;
      const n = damage(b);
      if (n) this.harm(b, n, tr("Grenade"));
    }
    const self = damage(this.p);
    if (self) this.hurtPlayer(Math.ceil(self * 0.7), g);
  }
  private grenadesStep(dt: number) {
    for (const g of this.bombs) {
      g.vy -= 14 * dt;
      const bounce = (x: number, z: number) => blocked(x, z, 0.09, g.y - 0.07);
      if (bounce(g.x + g.vx * dt, g.z)) g.vx *= -0.43;
      else g.x += g.vx * dt;
      if (bounce(g.x, g.z + g.vz * dt)) g.vz *= -0.43;
      else g.z += g.vz * dt;
      let floor = 0.095;
      for (const b of blocks) {
        if (Math.abs(g.x - b.x) < b.w / 2 + 0.085 && Math.abs(g.z - b.z) < b.d / 2 + 0.085 && g.y > b.h)
          floor = Math.max(floor, b.h + 0.095);
      }
      g.y += g.vy * dt;
      if (g.y < floor) {
        g.y = floor;
        g.vy = Math.abs(g.vy) * 0.34;
        g.vx *= 0.72;
        g.vz *= 0.72;
      }
      g.fuse -= dt;
      if (g.fuse <= 0) this.blast(g);
    }
    if (this.bombs.length) this.bombs = this.bombs.filter((g) => g.fuse > 0);
  }
  private bot(b: Bot, dt: number) {
    if (!b.health) {
      b.down += dt;
      b.hurt = 0;
      b.flash = 0;
      return;
    }
    b.flash = Math.max(0, b.flash - dt);
    b.hurt = Math.max(0, b.hurt - dt);
    const muzzle = { x: b.x, y: 1.41, z: b.z };
    const distance = dist(this.p, b);
    const los = distance < 33 && visible(muzzle, this.p);
    b.seen ||= los || this.elapsed > 5 + b.index * 3;
    if (!b.seen) return;
    const destination = los ? this.p : this.routes.next(b);
    const angle = Math.atan2(destination.x - b.x, b.z - destination.z);
    b.yaw = angle;
    const side = los ? 0.91 * Math.sin(this.elapsed * 1.54 + b.index * 3) : 0;
    const advance = los ? (distance > 14 ? 1.1 : distance < 4 ? -1 : 0) : destination === b ? 0 : 2.05;
    const vx = advance * Math.sin(angle) + side * Math.cos(angle),
      vz = -advance * Math.cos(angle) + side * Math.sin(angle);
    if (this.elapsed > 0.95) {
      let dx = vx * dt,
        dz = vz * dt;
      for (const friend of this.bots) {
        if (friend !== b && friend.health > 0 && dist(friend, b) < 0.78) {
          dx += (b.x - friend.x) * dt * 3;
          dz += (b.z - friend.z) * dt * 3;
        }
      }
      slide(b, dx, dz);
      b.moving = Math.hypot(dx, dz) > dt * 0.2;
      b.stride += Math.hypot(dx, dz) * 4;
    }
    b.wait -= dt;
    if (!los) b.wait = Math.max(0.45, b.wait);
    if (los && b.wait <= 0) {
      b.wait = 0.87 + this.random() * 0.7;
      b.flash = 0.11;
      this.play("hostile");
      const hit = this.random() < clamp(0.76 - distance * 0.014 - this.moving * 0.16, 0.24, 0.79);
      const end = { ...this.p };
      if (hit) this.hurtPlayer(6 + Math.floor(this.random() * 5), b);
      const miss = hit ? 0.07 : (this.random() - 0.5) * 3;
      end.x += Math.cos(angle) * miss;
      end.z += Math.sin(angle) * miss;
      end.y -= hit ? 0.16 : 0.55;
      this.fx("incoming", muzzle, 0.13, end);
    }
  }
  tick(seconds: number) {
    if (this.online) return this.online.tick(seconds);
    if (this.mode !== "live") return;
    let left = Math.min(0.1, seconds);
    while (left > 0 && this.mode === "live") {
      const dt = Math.min(1 / 90, left);
      left -= dt;
      this.step(dt);
    }
    if ((this.timeToDraw -= seconds) <= 0 || this.mode !== "live") {
      this.timeToDraw = 0.065;
      this.update();
    }
  }
  private step(dt: number) {
    this.elapsed += dt;
    for (const key of ["hit", "flash", "hurt", "swap", "throwing", "killTime", "cooldown"] as const)
      this[key] = Math.max(0, this[key] - dt);
    this.kick = Math.max(0, this.kick - dt * 3.2);
    if (this.reload > 0 && (this.reload = Math.max(0, this.reload - dt)) === 0) {
      const n = Math.min(this.weapon.mag - this.mag[this.active], this.reserve[this.active]);
      this.mag[this.active] += n;
      this.reserve[this.active] -= n;
    }
    const input = Math.hypot(this.walk, this.strafe),
      speed = ((this.aiming ? 2.35 : this.sprint ? 7.3 : 4.65) * dt) / Math.max(1, input);
    this.moving = Math.min(1, input);
    this.stride += input * speed * 2;
    slide(
      this.p,
      (Math.sin(this.yaw) * this.walk + Math.cos(this.yaw) * this.strafe) * speed,
      (-Math.cos(this.yaw) * this.walk + Math.sin(this.yaw) * this.strafe) * speed,
    );
    this.lift -= 14 * dt;
    this.p.y += this.lift * dt;
    if (this.p.y <= 1.64) {
      this.lift = 0;
      this.p.y = 1.64;
    }
    if (this.effects.length) {
      for (const e of this.effects) e.life -= dt;
      this.effects = this.effects.filter((e) => e.life > 0);
    }
    if (this.trigger) this.fire();
    this.grenadesStep(dt);
    this.routes.update(this.p);
    const assist = this.kitten.step(this, this.routes, dt);
    if (assist) {
      this.fx("support", assist.from, 0.14, assist.to);
      this.play("support");
    }
    for (const b of this.bots) this.bot(b, dt);
    this.capture = dist(this.p, relay) < distanceToWin ? Math.min(3, this.capture + dt) : 0;
    this.wonByLink = this.capture >= 3;
    if (!this.health || this.elapsed >= roundSeconds) this.mode = "lost";
    else if (this.wonByLink || this.kills === this.bots.length) this.mode = "won";
    if (this.mode !== "live") this.release();
  }
}
