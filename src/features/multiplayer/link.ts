import { io, type Socket } from "socket.io-client";
import { arenaOrigin, type Invite } from "./invite";

type Seat = { name: string; ready: boolean; online: boolean; swap: boolean };
type Result = { winner: number; score: number[]; reason: string };
export type Lobby = {
  code: string;
  rev: number;
  phase: "lobby" | "match" | "result";
  private: boolean;
  seats: (Seat | null)[];
  result: Result | null;
};
type Ticket = { slot: number; resume: string; code: string };
type Route = { v: number; node: string; origin: string; program: string };
export type JoinMode = "quick" | "private" | "join";
type Options<State> = {
  game: string;
  program: string;
  directory: string;
  notify: () => void;
  onRoom: (room: Lobby) => void;
  onFrame: (state: State) => void;
  onDrop: () => void;
};
export class ArenaLink<State> {
  private socket?: Socket;
  private ticket?: Ticket;
  private node = "";
  private timeout?: ReturnType<typeof setTimeout>;
  private lastFrame = 0;
  private serial = 0;
  private roomRev = 0;
  private options: Options<State>;
  status: "menu" | "connecting" | "online" | "reconnecting" | "failed" = "menu";
  error = "";
  room?: Lobby;
  get slot() {
    return this.ticket?.slot ?? -1;
  }
  get invite() {
    return this.ticket ? this.node + "." + this.ticket.code : "";
  }
  constructor(options: Options<State>) {
    this.options = options;
  }
  private arm(ms: number, reason: string) {
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => this.fail(reason), ms);
  }
  private detach() {
    clearTimeout(this.timeout);
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = undefined;
    this.serial++;
  }
  private fail = (reason: string) => {
    this.detach();
    this.error = reason;
    this.status = "failed";
    this.options.onDrop();
    this.options.notify();
  };
  open(mode: JoinMode, name: string, invite?: Invite) {
    this.close();
    this.error = "";
    this.status = "connecting";
    this.options.notify();
    const { directory, game, program } = this.options;
    const node = invite?.node;
    const base = new URL(directory || location.origin, location.href).origin;
    const connect = (origin: string, route?: Route) => {
      const serial = ++this.serial;
      // This transport never inherits the Space account, wallet or auth callbacks.
      const s = (this.socket = io(origin + "/arena", {
        forceNew: true,
        transports: ["websocket"],
        reconnectionDelay: 500,
        reconnectionDelayMax: 2200,
        timeout: 5500,
        autoConnect: false,
      }));
      const join = () => {
        const ticket = this.ticket;
        s.emit("join", {
          game,
          program,
          node: this.node,
          name,
          mode: ticket ? "join" : mode,
          code: ticket?.code ?? invite?.code,
          resume: ticket?.resume,
        });
      };
      s.on("arena online", (version: number) => {
        if (version !== 1) return this.fail("version");
        if (this.node) join();
        else s.emit("locate", { game, program, node, private: mode === "private" });
      });
      s.on("route", (r: Route) => {
        if (this.node || route) return;
        const target = arenaOrigin(r.origin);
        if (!target || r.v !== 1 || r.program !== program || !r.node || (node && r.node !== node))
          return this.fail("version");
        this.node = r.node;
        if (target === "local") join();
        else {
          this.detach();
          this.arm(10000, "offline");
          connect(target, r);
        }
      });
      s.on("ticket", (t: Ticket) => {
        this.ticket = t;
        this.options.notify();
      });
      s.on("arena", (room: Lobby) => {
        if (!this.ticket || room.code !== this.ticket.code || room.rev <= this.roomRev) return;
        clearTimeout(this.timeout);
        this.status = "online";
        this.error = "";
        this.room = room;
        this.roomRev = room.rev;
        if (room.phase !== "match") this.lastFrame = 0;
        this.options.onRoom(room);
        this.options.notify();
      });
      s.on("frame", (msg: { code: string; rev: number; tick: number; state: State }) => {
        if (
          this.room?.phase !== "match" ||
          this.status !== "online" ||
          msg.code !== this.room.code ||
          msg.rev !== this.roomRev ||
          msg.tick <= this.lastFrame
        )
          return;
        this.lastFrame = msg.tick;
        this.options.onFrame(msg.state);
      });
      s.on("failure", (reason: string) => {
        if (this.status === "online" && (reason === "rate" || reason === "phase" || reason === "started")) return;
        this.fail(reason);
      });
      s.on("disconnect", () => {
        if (serial !== this.serial) return;
        if (!this.ticket) return this.fail("offline");
        if (this.status !== "reconnecting") this.arm(15000, "expired");
        this.status = "reconnecting";
        this.options.onDrop();
        this.options.notify();
      });
      s.connect();
    };
    this.arm(10500, "offline");
    connect(base);
  }
  control(kind: "ready" | "switch" | "again") {
    if (this.status === "online") this.socket?.emit("control", { kind });
  }
  input(intent: object) {
    if (this.status === "online" && this.room?.phase === "match") this.socket?.volatile.emit("input", intent);
  }
  close() {
    if (this.ticket && this.socket?.connected) this.socket.emit("control", { kind: "leave" });
    this.detach();
    this.room = undefined;
    this.ticket = undefined;
    this.node = "";
    this.lastFrame = this.roomRev = 0;
    this.status = "menu";
    this.error = "";
  }
}
