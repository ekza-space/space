import { tr } from "../../../i18n";
import type { Socket } from "socket.io-client";
import type { Academy } from "../session";
import {
  arena,
  puzzle,
  fire,
  intercept,
  startDial,
  levelOf,
  nextRound,
  type Arena,
  type Levels,
} from "./rules";

type Mode = "bot" | "pair" | "online";
type Phase = "attack" | "scan" | "defense" | "flight" | "result";
type State = {
  page: "home" | "lobby" | "battle";
  mode: Mode;
  level: Levels;
  phase: Phase;
  game: Arena;
  me: number;
  games: Arena[];
  connected: boolean;
  busy: boolean;
  error: string;
  route: number;
  b: number;
  t: number;
  z: number;
  hints: boolean;
  muted: boolean;
};
const attackControls = (game: Arena) => {
  const q = puzzle(game, 0);
  return { phase: "attack" as const, route: 0, b: startDial(q), t: 3, z: 0, hints: false };
};
const initial = (): State => {
  const game = arena(3, 0);
  return {
    page: "home",
    mode: "bot",
    level: 1,
    game,
    me: 0,
    games: [],
    connected: false,
    busy: false,
    error: "",
    muted: false,
    ...attackControls(game),
  };
};
export const controlling = (s: State) => (s.phase === "attack" ? s.game.turn % 2 : 1 - (s.game.turn % 2));
export const myTurn = (s: State) => s.mode === "pair" || controlling(s) === s.me;
export const flying = (phase: Phase) => phase === "flight" || phase === "scan";
export class Duel {
  private state = initial();
  private listeners = new Set<() => void>();
  private socket?: Socket;
  private rev = -1;
  private timeout?: ReturnType<typeof setTimeout>;
  age = 0;
  time = 0;
  enabled = true;
  // Orbit controls keep their frame-to-frame values outside React.
  camera = { az: 0, tilt: 0.24, zoom: 1, flat: false };
  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  constructor(readonly session: Academy) {}
  private startTurn(game: Arena) {
    this.time = 0;
    this.age = 0;
    Object.assign(this.camera, {
      az: levelOf(game.turn) === 3 ? -0.46 : 0,
      tilt: levelOf(game.turn) === 3 ? 0.46 : 0,
      flat: levelOf(game.turn) !== 3,
      zoom: 1,
    });
    this.set({ page: "battle", game, ...attackControls(game) });
  }
  level(level: Levels) {
    this.set({ level });
  }
  select(route: number) {
    const s = this.state;
    if (s.phase !== "attack" || !myTurn(s) || s.busy) return;
    const q = puzzle(s.game, route);
    this.set({ route, b: startDial(q), hints: false });
  }
  adjust(key: "b" | "t" | "z", value: number) {
    const s = this.state;
    if (!myTurn(s) || s.busy || !Number.isInteger(value)) return;
    const q = puzzle(s.game, s.route);
    const clamp = (a: number, b: number) => Math.max(a, Math.min(b, value));
    if (key === "b" && s.phase === "attack")
      this.set({ b: clamp(q.k * q.duration - 2, q.k * q.duration + 3) });
    if (key === "t" && s.phase === "defense") this.set({ t: clamp(2, q.duration - 1) });
    if (key === "z" && s.phase === "defense" && q.curve) this.set({ z: clamp(-5, 5) });
  }
  hint() {
    this.set({ hints: !this.state.hints });
  }
  mute() {
    this.set({ muted: !this.state.muted });
  }
  local(mode: "bot" | "pair", me = 0) {
    const game = arena(this.state.level, Math.floor(Math.random() * 65536));
    game.pilots = [0, 1].map((i) => ({
      id: "",
      name: mode === "pair" ? (i ? tr("Янтарь") : tr("Лазурь")) : i === me ? tr("Вы") : tr("Бот"),
    }));
    this.set({ mode, me, error: "", busy: false });
    this.startTurn(game);
  }
  private accept(game: Arena) {
    const last = this.state.game;
    if (this.state.page !== "battle" || game.turn !== last.turn || game.id !== last.id) {
      this.startTurn(game);
      return;
    }
    if (game.block && !last.block) {
      this.age = 0;
      this.time = 1;
      this.set({ game, t: game.block.t, z: game.block.z, phase: "flight", hints: false });
    } else if (game.shot && !last.shot) {
      this.age = 0;
      this.time = 0;
      this.set({
        game,
        route: game.shot.route,
        b: game.shot.b,
        phase: game.winner === null ? "scan" : "flight",
        hints: false,
      });
    } else this.set({ game });
  }
  private submit(bot = false) {
    const s = this.state;
    if (s.busy || s.page !== "battle" || (!bot && !myTurn(s))) return;
    const g = s.game;
    if (s.phase === "attack") {
      const route = bot ? Math.floor(Math.random() * 2) : s.route;
      const shot = { route, b: bot ? puzzle(g, route).b : s.b };
      if (s.mode === "online") this.send({ kind: "shoot", id: g.id, turn: g.turn, ...shot });
      else this.accept(fire(g, shot));
    } else if (s.phase === "defense") {
      const q = puzzle(g, s.route);
      const t = q.future[0];
      const hit = (g.seed + g.turn * 3) % 10 < 6;
      const miss = Array.from({ length: q.duration - 2 }, (_, i) => i + 2).find(
        (v) => !q.future.includes(v),
      )!;
      const block = bot ? { t: hit ? t : miss, z: hit ? q.z(t) : 0 } : { t: s.t, z: s.z };
      if (s.mode === "online") this.send({ kind: "block", id: g.id, turn: g.turn, ...block });
      else this.accept(intercept(g, block));
    }
  }
  launch() {
    this.submit();
  }
  ready() {
    const { game: g, mode, phase, busy } = this.state;
    if (phase !== "result" || g.turn >= 5 || busy) return;
    if (mode === "online") this.send({ kind: "next", id: g.id, turn: g.turn });
    else this.startTurn(nextRound(g));
  }
  replay() {
    const s = this.state;
    if (s.phase !== "result" || s.game.ready[s.me]) return;
    this.time = 0;
    this.age = 0;
    this.set({ phase: "flight", hints: false });
  }
  advance(dt: number) {
    const s = this.state;
    if (!this.enabled || s.page !== "battle" || !(dt > 0)) return;
    const delta = Math.min(0.1, dt);
    this.age += delta;
    if (!flying(s.phase)) {
      if (s.mode === "bot" && !myTurn(s) && s.phase !== "result" && this.age > 2.1) this.submit(true);
      return;
    }
    const q = puzzle(s.game, s.route);
    const caught = s.game.block && q.valid(s.game.block);
    const end = s.phase === "scan" ? 1 : caught ? s.t : q.duration;
    this.time = Math.min(end, this.time + delta * (s.phase === "scan" ? 0.82 : 1.04 + q.level * 0.29));
    if (this.time >= end) {
      this.age = 0;
      this.set({ phase: s.phase === "scan" ? "defense" : "result" });
    }
  }
  private clear() {
    clearTimeout(this.timeout);
    this.timeout = undefined;
  }
  private offline = (message: string) => {
    this.clear();
    this.set({ page: "lobby", games: [], busy: false, connected: false, error: message });
  };
  network() {
    this.closeSocket();
    this.set({ mode: "online", page: "lobby", games: [], connected: false, error: "", busy: false });
    const socket = (this.socket = this.session.connectDuel?.());
    if (!socket) return this.offline(tr("В этом режиме доступны бои с ботом и на одном устройстве."));
    const key = this.session.partyKey;
    // A disconnected private seat is retired. Never replay the key on a new socket.
    const endParty = (message: string) => {
      this.closeSocket();
      this.offline(message);
    };
    const fail = () => key
      ? endParty(tr("Connection lost. Try again."))
      : this.offline(tr("Связь с ареной потеряна. Можно подключиться снова."));
    socket.on("disconnect", fail);
    socket.on("connect_error", fail);
    socket.on("connect", () => {
      this.rev = -1;
      if (key) socket.emit("act", { kind: "party", name: this.session.nickname || tr("Пилот"), key });
    });
    socket.on("reject", (reason: string) => {
      if (key && !this.state.game.id) {
        endParty(reason === "full" ? tr("Арена уже занята.") : tr("This invitation expired. Ask for a new one."));
        return;
      }
      this.clear();
      this.set({
        busy: false,
        error: reason === "full" ? tr("Арена уже занята.") : tr("Ход отклонён. Проверь очередь хода."),
      });
    });
    socket.on("arenas", ({ rev, games }: { rev: number; games: Arena[] }) => {
      if (rev <= this.rev) return;
      this.rev = rev;
      const g = games.find((v) => v.pilots.some((p) => p.id === socket.id));
      const s = this.state;
      // The public lobby snapshot can arrive before our party join is processed.
      if (key && !g && !s.game.id) return;
      const changed = !g || JSON.stringify(g) !== JSON.stringify(s.game);
      if (changed) this.clear();
      const gone = !g && s.game.id > 0;
      // The other pilot may exit while our last animation is still playing.
      if (gone && s.page === "battle" && s.game.turn === 5 && s.game.winner !== null) {
        this.closeSocket();
        this.set({ games: [], connected: false, busy: false });
        return;
      }
      if (key && gone) {
        endParty(s.page === "battle" ? tr("Соперник вышел из боя.") : tr("This invitation expired. Ask for a new one."));
        return;
      }
      this.set({
        games: key ? [] : games,
        connected: true,
        me: g?.pilots.findIndex((p) => p.id === socket.id) ?? 0,
        ...(changed
          ? { busy: false, error: gone && s.page === "battle" ? tr("Соперник вышел из боя.") : "" }
          : {}),
      });
      if (!g || g.pilots.length === 1) this.set({ page: "lobby", game: g ?? arena(3, 0) });
      else if (changed) this.accept(g);
    });
    this.timeout = setTimeout(fail, 9000);
    socket.connect();
  }
  private send(action: object) {
    if (this.state.busy || !this.socket?.connected) return;
    this.set({ busy: true, error: "" });
    this.clear();
    this.timeout = setTimeout(() => {
      this.set({ busy: false, error: tr("Нет ответа. Попробуй ещё раз.") });
    }, 7000);
    this.socket.emit("act", action);
  }
  create() {
    this.send({ kind: "create", level: this.state.level, name: this.session.nickname || tr("Пилот") });
  }
  join(id: number) {
    this.send({ kind: "join", id, name: this.session.nickname || tr("Пилот") });
  }
  private closeSocket() {
    this.clear();
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = undefined;
    this.rev = -1;
  }
  home = () => {
    this.closeSocket();
    this.time = 0;
    this.age = 0;
    this.set({ ...initial(), level: this.state.level, muted: this.state.muted });
  };
}
const games = new WeakMap<Academy, Duel>();
export function duel(session: Academy) {
  let game = games.get(session);
  if (!game) {
    game = new Duel(session);
    games.set(session, game);
  }
  return game;
}
export const views = new WeakMap<Duel, HTMLElement>();
