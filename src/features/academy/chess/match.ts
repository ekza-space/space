import { ClubFloor, layout } from "./clubFloor";
import { tr } from "../../../i18n";
import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import type { Socket } from "socket.io-client";
import type { Academy } from "../session";
import { moveText, positionOf } from "./study";

type Player = { id: string; name: string };
export type Table = {
  slot?: number;
  id: number;
  game?: number;
  delta?: number;
  white: Player | null;
  black: Player | null;
  fen: string;
  ply: number;
  last: string | null;
  result: keyof typeof results | null;
};
type Club = { revision: number; limit: number; tables: Table[] };
const results = {
  interrupted: tr("Партия прервана"),
  draw: tr("Ничья"),
  whiteMate: tr("Мат · победили белые"),
  blackMate: tr("Мат · победили чёрные"),
  whiteLeft: tr("Белые сдались · победили чёрные"),
  blackLeft: tr("Чёрные сдались · победили белые"),
};
const errors: Record<string, string> = {
  auth: tr("Для сетевой партии войдите в Ekza Hub."),
  duplicate: tr("Ваш аккаунт уже за другим столом."),
  storage: tr("Архив временно недоступен. Попробуйте позже."),
  rate: tr("Слишком быстро. Попробуйте ещё раз."),
  turn: tr("Сейчас ход соперника"),
  illegal: tr("Недопустимый ход"),
  occupied: tr("Место уже занято"),
  seat: tr("Место недоступно"),
  full: tr("Все столы заняты"),
};
type State = {
  view: "study" | "local" | "lobby" | "seat" | "watch";
  status: "connecting" | "ready" | "offline";
  tables: Table[];
  limit: number;
  table?: Table;
  side?: Color;
  mode: "match";
  blind: false;
  playing: false;
  hint: 0;
  selected?: Square;
  options: Move[];
  promotion?: Square;
  flipped: boolean;
  ply: number;
  result: string;
  error: string;
  busy: boolean;
  login?: boolean;
  nearby?: number;
};
const clear = { selected: undefined, options: [], promotion: undefined, busy: false, error: "" };
const initial: State = {
  login: false,
  nearby: undefined,
  ...clear,
  view: "study",
  status: "offline",
  tables: [],
  limit: 0,
  mode: "match",
  blind: false,
  playing: false,
  hint: 0,
  flipped: false,
  ply: 0,
  result: "",
};

export class Match {
  constructor(readonly session: Academy) {}
  readonly floor = new ClubFloor();
  get onFloor() {
    const { roster, xr } = this.session.snapshot();
    return this.state.view === "lobby" && !!roster && !xr;
  }
  get walking() {
    return this.onFloor && !this.session.snapshot().focus;
  }
  proximity(slot?: number) {
    if (slot !== this.state.nearby) this.set({ nearby: slot });
  }
  private game = new Chess();
  position = positionOf(this.game);
  private state: State = initial;
  private listeners = new Set<() => void>();
  private socket?: Socket;
  private revision = -1;
  dismissLogin = () => this.set({ login: false, error: "" });
  museum = (section = "") => {
    this.close();
    this.session.go("#museum" + (section ? "=" + section : ""));
  };
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  snapshot = () => this.state;
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    if (patch.tables) this.floor.plan = layout(patch.tables, this.state.limit || 3);
    this.listeners.forEach((cb) => cb());
  }
  private disconnect() {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = undefined;
    this.revision = -1;
  }
  close = () => {
    this.disconnect();
    if (this.state.view !== "study") this.set({ ...initial, table: undefined, side: undefined });
  };
  toStudy = () => {
    this.close();
    if (this.session.snapshot().roster) this.session.go("#chess");
  };
  toClub = () => {
    if (this.session.snapshot().roster) this.session.toChess();
    else this.enter();
  };
  local = () => {
    this.disconnect();
    this.game = new Chess();
    this.position = positionOf(this.game);
    this.set({ ...initial, table: undefined, side: undefined, view: "local" });
  };
  enter = () => {
    if (!this.session.connectClub) return;
    this.disconnect();
    const socket = (this.socket = this.session.connectClub());
    this.set({ ...initial, table: undefined, side: undefined, view: "lobby", status: "connecting" });
    // An interrupted session never silently rejoins a seat under a new ID.
    const unavailable = () => {
      this.disconnect();
      this.set({
        ...initial,
        table: undefined,
        side: undefined,
        view: "lobby",
        error: tr("Связь с клубом потеряна. Можно играть вдвоём на этом устройстве."),
      });
    };
    socket.on("disconnect", unavailable);
    socket.on("connect_error", unavailable);
    socket.on("reject", (reason: string) =>
      this.set({ ...clear, error: errors[reason] || tr("Стол недоступен") }),
    );
    socket.on("club", (room: Club) => {
      if (room.revision <= this.revision) return;
      this.revision = room.revision;
      const mine = room.tables.find((t) => t.white?.id === socket.id || t.black?.id === socket.id);
      if (mine) return this.showTable(mine, mine.white?.id === socket.id ? "w" : "b");
      if (this.state.view === "watch") {
        const table = room.tables.find((t) => t.id === this.state.table?.id);
        if (table) {
          this.set({ tables: room.tables, limit: room.limit });
          this.showTable(table);
          return;
        }
      }
      this.set({
        status: "ready",
        view: "lobby",
        tables: room.tables,
        limit: room.limit,
        ...(this.state.table
          ? {
              ...clear,
              side: undefined,
              table: undefined,
              error: this.state.view === "watch" ? tr("Партия завершена. Стол освободился.") : "",
            }
          : {}),
      });
    });
    socket.connect();
  };
  private showTable(table: Table, side?: Color) {
    const same = table.id === this.state.table?.id;
    const prev = this.state.table;
    if (
      same &&
      prev?.ply === table.ply &&
      prev?.result === table.result &&
      prev?.black?.id === table.black?.id &&
      prev?.white?.id === table.white?.id
    )
      return;
    // Animate the server's move only when our previous position is contiguous.
    let move: Move | undefined;
    if (same && prev && table.ply === prev.ply + 1 && table.last) {
      try {
        move = this.game.move(table.last);
      } catch {
        /* restore from the full position below */
      }
    }
    if (!move) this.game = new Chess(table.fen);
    this.position = positionOf(this.game, move);
    this.set({
      ...clear,
      view: side ? "seat" : "watch",
      status: "ready",
      table,
      side,
      ply: table.ply,
      flipped: same ? this.state.flipped : side === "b",
      result: table.result ? results[table.result] : "",
    });
  }
  private send(action: object) {
    if (!this.socket?.connected || this.state.busy) return;
    this.set({ ...clear, busy: true });
    this.socket.emit("act", action);
  }
  open = (id: number, slot?: number) => {
    if (this.state.view !== "lobby" || this.state.status !== "ready" || this.state.busy) return;
    const t = this.state.tables.find((t) => t.id === id);
    if (t && (t.black || t.result)) {
      this.showTable(t);
      return;
    }
    if (!this.session.snapshot().chessName) {
      this.set({ login: true, error: errors.auth });
      return;
    }
    this.send({ kind: "sit", table: id, slot });
  };
  leave = () => {
    const { view, table } = this.state;
    if (view === "watch") {
      this.set({ ...clear, view: "lobby", table: undefined, side: undefined, flipped: false, result: "" });
      return;
    }
    if (view === "seat" && table) this.send({ kind: "leave", table: table.id });
    else this.toStudy();
  };
  resign = () => {
    if (this.state.table) this.send({ kind: "resign", table: this.state.table.id });
  };
  flip = () => this.set({ flipped: !this.state.flipped });
  // The hall and camera expand together. Tables keep roughly human scale.
  get hallScale() {
    if (this.state.view !== "lobby") return 1;
    if (this.onFloor) return this.floor.plan.scale;
    return Math.max(1, Math.sqrt((this.state.tables.length + 1) / 2));
  }
  get playable() {
    const { view, table, side, result, busy } = this.state;
    return (
      !result &&
      !busy &&
      (view === "local" || (view === "seat" && !!table?.black && side === this.game.turn()))
    );
  }
  get instruction() {
    const { view, table, result, promotion, error } = this.state;
    if (error || result) return error || result;
    if (promotion) return tr("Выберите фигуру для превращения");
    if (view === "lobby")
      return this.state.status === "ready"
        ? tr("Выберите стол, чтобы сесть или посмотреть партию")
        : tr("Подключаемся к клубу…");
    if (table && !table.black) return tr("Ждём второго игрока");
    const turn = this.game.turn() === "w" ? tr("Ход белых") : tr("Ход чёрных");
    return (
      (view === "seat"
        ? this.state.side === this.game.turn()
          ? tr("Ваш ход")
          : tr("Ход соперника")
        : turn) + (this.position.check ? " " + tr("· шах") : "")
    );
  }
  get note() {
    return !this.position.move && this.state.table?.last
      ? this.state.table.last
      : moveText(this.position.move);
  }
  pick = (square: Square, promotion?: PieceSymbol) => {
    if (!this.playable) return;
    const { options, selected, table, ply, view } = this.state;
    const choice = options.filter((m) => m.to === square);
    if (choice.length && selected) {
      if (choice.length > 1 && !promotion) {
        this.set({ promotion: square });
        return;
      }
      const selectedMove = choice.find((m) => m.promotion === promotion);
      if (!selectedMove) return;
      if (view === "seat" && table) {
        this.send({ kind: "move", table: table.id, ply, uci: selected + square + (promotion ?? "") });
        return;
      }
      const move = this.game.move(selectedMove);
      this.position = positionOf(this.game, move);
      const result = this.game.isCheckmate()
        ? results[move.color === "w" ? "whiteMate" : "blackMate"]
        : this.game.isDraw()
          ? results.draw
          : "";
      this.set({ ...clear, ply: ply + 1, result });
      return;
    }
    const moves = this.game.moves({ square, verbose: true });
    this.set(moves.length && selected !== square ? { ...clear, selected: square, options: moves } : clear);
  };
}
export function match(session: Academy) {
  return (session.match ??= new Match(session));
}
