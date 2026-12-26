import { ArenaLink, type Lobby } from "../../multiplayer/link";
import { Nightshift, roundSeconds, slide, type Bot, type Weapon } from "../session";
import type { XYZ } from "../layout";
import { tr } from "../../../i18n";

type Fighter = XYZ & {
  yaw: number;
  pitch: number;
  hp: number;
  weapon: Weapon;
  mag: number[];
  reserve: number[];
  grenades: number;
  reload: number;
  cooldown: number;
  swap: number;
  throwing: number;
  kills: number;
};
type Event =
  | { type: "shot"; by: number; from: XYZ; to: XYZ; hit: boolean }
  | { type: "blast"; by: number; from: XYZ }
  | { type: "hit"; by: number; id: number; down: boolean; head: boolean };
type State = {
  round: number;
  attack: number;
  seconds: number;
  score: number[];
  countdown: number;
  capture: number;
  previous: [number, string] | null;
  players: Fighter[];
  bombs: Nightshift["bombs"];
  effects: Event[];
};

export class Squads {
  readonly link: ArenaLink<State>;
  frame?: State;
  private interval?: ReturnType<typeof setInterval>;
  private seq = 0;
  private requests = { fire: false, load: false, jump: false, toss: false };
  private target = { x: 0, y: 0, z: 0 };
  private pendingWeapon?: Weapon;
  private session: Nightshift;
  constructor(s: Nightshift, directory: string) {
    this.session = s;
    this.link = new ArenaLink({
      directory,
      game: "nightshift",
      program: "nightshift-v1",
      notify: () => s.update(),
      onRoom: this.room,
      onDrop: () => {
        this.freeze();
        if (s.online) s.pause();
      },
      onFrame: this.apply,
    });
  }
  get team() {
    return Math.floor(this.link.slot / 2);
  }
  get mate() {
    return this.link.slot ^ 1;
  }
  get attacking() {
    return this.team === this.frame?.attack;
  }
  get canMove() {
    return (
      this.session.mode === "live" &&
      this.session.health > 0 &&
      this.frame?.countdown === 0 &&
      this.link.status === "online"
    );
  }
  get spectator() {
    return this.session.health <= 0 && !!this.frame?.players[this.mate]?.hp;
  }
  private freeze = () => {
    this.session.release();
    this.requests = { fire: false, load: false, jump: false, toss: false };
  };
  private clear = () => {
    clearInterval(this.interval);
    this.interval = undefined;
    this.frame = undefined;
    if (this.session.online === this) {
      this.session.release();
      this.session.reset();
    }
  };
  close = () => {
    this.link.close();
    this.clear();
    this.session.update();
  };
  private room = (room: Lobby) => {
    if (room.phase !== "match") return this.clear();
    if (this.interval) return;
    const s = this.session;
    s.reset();
    s.online = this;
    s.mode = "live";
    s.bots = [];
    this.interval = setInterval(this.send, 50);
  };
  request(key: keyof Squads["requests"]) {
    if (this.canMove) this.requests[key] = true;
  }
  select(w: Weapon) {
    if (this.canMove) {
      this.pendingWeapon = w;
      this.session.active = w;
      this.session.aiming = false;
    }
  }
  private send = () => {
    const s = this.session;
    if (!this.frame || this.frame.countdown || !s.health) return;
    const on = this.canMove;
    const axis = (v: number) => Math.min(1, Math.max(-1, v));
    this.link.input({
      seq: ++this.seq,
      yaw: s.yaw % (2 * Math.PI),
      pitch: s.pitch,
      weapon: s.active,
      aim: on && s.aiming,
      sprint: on && s.sprint,
      walk: on ? axis(s.walk) : 0,
      strafe: on ? axis(s.strafe) : 0,
      fire: on && (s.trigger || this.requests.fire),
      jump: on && this.requests.jump,
      toss: on && this.requests.toss,
      load: on && this.requests.load,
    });
    this.requests = { fire: false, load: false, jump: false, toss: false };
  };
  private apply = (state: State) => {
    const s = this.session,
      id = this.link.slot,
      me = state.players[id];
    if (!me) return;
    const round = this.frame?.round !== state.round;
    if (round) {
      this.freeze();
      s.effects = [];
      s.bots = [];
      s.yaw = me.yaw;
      s.pitch = me.pitch;
      s.active = me.weapon;
      s.p = { x: me.x, y: me.y, z: me.z };
      s.flash = s.hurt = s.hit = s.killTime = s.kick = 0;
      this.pendingWeapon = undefined;
    }
    this.frame = state;
    s.health = me.hp;
    const eye = this.spectator ? state.players[this.mate] : me;
    this.target = { x: eye.x, y: eye.y, z: eye.z };
    if (!me.hp) {
      s.release();
      if (this.spectator) {
        s.yaw = eye.yaw;
        s.pitch = eye.pitch;
      }
    }
    if (this.pendingWeapon === me.weapon) this.pendingWeapon = undefined;
    s.active = this.pendingWeapon ?? me.weapon;
    s.elapsed = roundSeconds - state.seconds;
    s.capture = state.capture;
    s.bombs = state.bombs;
    s.mag = me.mag;
    s.reserve = me.reserve;
    s.grenades = me.grenades;
    if (me.reload && !s.reload) this.audio("reload");
    s.reload = me.reload / 30;
    s.cooldown = me.cooldown / 30;
    s.swap = me.swap / 30;
    s.throwing = me.throwing / 30;
    if (s.reload || s.throwing) s.aiming = false;
    const peers: Bot[] = [];
    state.players.forEach((v, i) => {
      if (i === id || (this.spectator && i === this.mate)) return;
      const old = s.bots.find((b) => b.index === i);
      const friend = i === this.mate;
      const b: Bot = old ?? {
        index: i,
        friend,
        x: v.x,
        z: v.z,
        y: v.y,
        yaw: v.yaw,
        health: v.hp,
        wait: 0,
        down: 0,
        flash: 0,
        hurt: 0,
        stride: 0,
        seen: friend,
        moving: false,
      };
      b.moving = Math.hypot(b.x - v.x, b.z - v.z) > 0.06;
      b.health = v.hp;
      b.yaw = v.yaw;
      peers.push(b);
    });
    s.bots = peers;
    for (const e of state.effects) {
      const who = s.bots.find((b) => b.index === e.by);
      if (e.type === "shot") {
        const mine = e.by === id;
        if (mine) {
          s.shots++;
          s.flash = 0.065;
          s.kick = Math.min(2, s.kick + (s.active ? 1.4 : 0.54));
          s.pitch = Math.min(1.25, s.pitch + (s.active ? 0.038 : s.aiming ? 0.003 : 0.006));
          this.audio(s.active ? "sniper" : "automatic");
        } else {
          if (who) {
            who.flash = 0.13;
            who.seen = true;
          }
          this.audio("hostile");
        }
        const from = { ...e.from, y: e.from.y - 0.2 };
        s.effects.push({
          kind: mine ? "shot" : who?.friend ? "support" : "incoming",
          p: from,
          end: e.to,
          life: 0.09,
          ttl: 0.09,
        });
        if (Math.hypot(e.to.x, e.to.z) < 45)
          s.effects.push({ kind: e.hit ? "hit" : "spark", p: e.to, life: 0.21, ttl: 0.21 });
      } else if (e.type === "blast") {
        s.effects.push({ kind: "blast", p: e.from, life: 0.68, ttl: 0.68 });
        this.audio("blast");
      } else {
        const victim = s.bots.find((b) => b.index === e.id);
        if (victim) {
          victim.hurt = 0.14;
          victim.seen = true;
        }
        if (e.id === id) {
          const source = state.players[e.by];
          s.hurt = 0.35;
          s.hurtYaw = Math.atan2(source.x - me.x, me.z - source.z);
        } else if (e.by === id) {
          s.hit = 0.165;
          s.headshot = e.head;
          s.hits++;
          if (e.down) {
            s.killTime = 1.5;
            s.lastKill = e.head ? tr("Headshot") : tr("Eliminated");
          }
        }
      }
    }
    if (s.effects.length > 48) s.effects.splice(0, s.effects.length - 48);
    s.update();
  };
  private audio(cue: Parameters<NonNullable<Nightshift["cue"]>>[0]) {
    if (this.session.sound) this.session.cue?.(cue);
  }
  tick(dt: number) {
    const s = this.session;
    if (!this.frame) return;
    dt = Math.min(0.09, dt);
    const p = s.p,
      to = this.target;
    const alpha = 1 - Math.exp(-dt * 12);
    if (Math.hypot(p.x - to.x, p.z - to.z) > 1.45) Object.assign(p, to);
    else {
      p.x += (to.x - p.x) * alpha;
      p.y += (to.y - p.y) * alpha;
      p.z += (to.z - p.z) * alpha;
    }
    const magnitude = this.canMove ? Math.hypot(s.strafe, s.walk) : 0;
    s.moving = Math.min(1, magnitude);
    if (magnitude) {
      const speed = ((s.aiming ? 2.35 : s.sprint ? 7.3 : 4.65) * dt) / Math.max(1, magnitude);
      const a = Math.sin(s.yaw),
        c = Math.cos(s.yaw);
      slide(p, (a * s.walk + c * s.strafe) * speed, (-c * s.walk + a * s.strafe) * speed);
      s.stride += magnitude * speed * 2;
    }
    for (const b of s.bots) {
      const v = this.frame.players[b.index];
      const x = (v.x - b.x) * alpha,
        z = (v.z - b.z) * alpha;
      b.x += x;
      b.z += z;
      b.y += (v.y - b.y) * alpha;
      b.stride += Math.hypot(x, z) * 4;
      b.flash = Math.max(0, b.flash - dt);
      b.hurt = Math.max(0, b.hurt - dt);
      if (!b.health) b.down += dt;
    }
    for (const key of ["hit", "flash", "hurt", "killTime"] as const) s[key] = Math.max(0, s[key] - dt);
    s.kick = Math.max(0, s.kick - dt * 3.2);
    s.effects = s.effects.filter((e) => (e.life -= dt) > 0);
  }
}
