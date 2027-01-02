import { ArenaLink } from "../multiplayer/link";
import { parseInvite } from "../multiplayer/invite";

// The public SDK transports a message. The host chooses the game, directory,
// program and socket, and keeps reconnection tickets outside the iframe.
function record(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && !!input && !Array.isArray(input);
}

export function arenaIntent(input: unknown) {
  if (!record(input)) return;
  const { seq, yaw, pitch, weapon, aim, sprint, walk, strafe, fire, jump, toss, load } = input;
  if (!Number.isSafeInteger(seq) || Number(seq) < 1 || (weapon !== 0 && weapon !== 1) ||
      ![yaw, pitch, walk, strafe].every(Number.isFinite) || Math.abs(Number(walk)) > 1 ||
      Math.abs(Number(strafe)) > 1 || Math.abs(Number(yaw)) > 7 || Math.abs(Number(pitch)) > 2 ||
      ![aim, sprint, fire, jump, toss, load].every(value => typeof value === "boolean")) return;
  return { seq, yaw, pitch, weapon, aim, sprint, walk, strafe, fire, jump, toss, load };
}

type Link = Pick<ArenaLink<unknown>, "open" | "close" | "status" | "error" | "room" | "invite" | "slot" | "control" | "input">;
type Options = ConstructorParameters<typeof ArenaLink<unknown>>[0];
type Frame = { send: (value: object) => void; invite: (code: string) => void; leave: () => void };

// A seat belongs to this tab, not to the render or the iframe. A friend gets
// a public lobby code. Only the local session keeps the original ArenaLink.
export class ArenaSession {
  private readonly link: Link;
  private frame?: Frame;
  private waiting?: () => void;
  private joined = false;
  private lobby = false;

  constructor(directory: string, connect: (options: Options) => Link = options => new ArenaLink(options)) {
    this.link = connect({
      directory, game: "nightshift", program: "nightshift-v1",
      notify: () => this.update(),
      onRoom: () => {}, // The link notifies after it accepts a room revision.
      onFrame: state => this.frame?.send({ type: "arena:frame", state }),
      onDrop: () => this.frame?.send({ type: "arena:drop" }),
    });
  }

  get invite() {
    return this.link.invite;
  }

  private update() {
    this.waiting?.();
    const { frame, link } = this;
    if (!frame || !this.joined) return;
    frame.send({ type: "arena:status", status: link.status, error: link.error,
      slot: link.slot, invite: link.invite, room: link.room });
    const inLobby = link.status === "online" && link.room?.private && link.room.phase === "lobby";
    frame.invite(inLobby && link.room?.seats.includes(null) ? link.invite : "");
    if (inLobby) this.lobby = true;
    else if (this.lobby && link.status !== "reconnecting") {
      this.lobby = false;
      frame.leave();
    }
  }

  private leave() {
    this.link.close();
    this.joined = false;
    this.frame?.invite("");
    if (this.lobby) this.frame?.leave();
    this.lobby = false;
  }

  close() {
    this.frame = undefined;
    this.leave();
  }

  // The host may reserve a seat before the reviewed game has downloaded.
  // Wait for the authoritative lobby, never just a ticket or a routing hint.
  reserve(name: string, signal: AbortSignal): Promise<string> {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const finish = (code?: string, error?: unknown) => {
        signal.removeEventListener("abort", cancel);
        this.waiting = undefined;
        if (code) resolve(code);
        else {
          this.close();
          reject(error ?? new Error("unavailable"));
        }
      };
      const cancel = () => finish(undefined, signal.reason);
      signal.addEventListener("abort", cancel, { once: true });
      this.waiting = () => {
        const { status, error, invite, room } = this.link;
        if (status === "failed") finish(undefined, new Error(error));
        if (status === "online") finish(room?.private && room.phase === "lobby" &&
          room.seats.includes(null) && parseInvite(invite)?.code === room.code ? invite : undefined);
      };
      try { this.link.open("private", name.slice(0, 96)); }
      catch (error) { finish(undefined, error); }
    });
  }

  attach(frame: Frame) {
    this.frame = frame;
    this.joined = false;
    return {
      close: () => {
        if (this.frame === frame) this.frame = undefined;
      },
      receive: (data: unknown) => {
        if (this.frame !== frame || !record(data)) return;
        if (data.type === "arena:close") return this.leave();
        if (data.type === "arena:open") {
          const { mode, name, invite } = data;
          if ((mode !== "private" && mode !== "quick" && mode !== "join") ||
              typeof name !== "string" || name.length > 96) return;
          const target = mode === "join" && typeof invite === "string" ? parseInvite(invite) : null;
          if (mode === "join" && !target) return;
          this.joined = true;
          // The verified frame subscribes before sending join. Replay the
          // seat here. Re-opening it would evict the host and close the room.
          if (target && this.link.invite === target.node + "." + target.code &&
              (this.link.status === "online" || this.link.status === "reconnecting")) return this.update();
          this.link.open(mode, name, target ?? undefined);
        } else if (this.joined && data.type === "arena:control") {
          const { kind } = data;
          if (kind === "ready" || kind === "switch" || kind === "again") this.link.control(kind);
        } else if (this.joined && data.type === "arena:input") {
          const intent = arenaIntent(data.intent);
          if (intent) this.link.input(intent);
        }
      },
    };
  }
}

// A frame gets one chance to claim the exact seat created for its route.
// A cancelled invitation or an abandoned download must not occupy a lobby.
export class PendingSeats {
  private seats = new Map<string, { arena: ArenaSession; timer: ReturnType<typeof setTimeout> }>();

  async prepare(arena: ArenaSession, name: string, signal: AbortSignal) {
    const code = await arena.reserve(name, signal);
    if (signal.aborted) {
      arena.close();
      throw signal.reason;
    }
    const timer = setTimeout(() => this.take(code)?.close(), 90_000);
    this.seats.set(code, { arena, timer });
    return code;
  }

  take(code: string) {
    const seat = this.seats.get(code);
    if (!seat) return;
    clearTimeout(seat.timer);
    this.seats.delete(code);
    return seat.arena;
  }
}
