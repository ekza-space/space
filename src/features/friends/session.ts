import { REALTIME_EVENTS as events, type RealtimeSocket } from "../../realtime/protocol";
import { destination, type Destination, type Invitation } from "./invitations";
import { validInvite } from "../my-space/model";

export type Person = { tag: string; displayName: string; handle: string };
export type Friend = Person & { online: boolean; canVisit: boolean };
type Settings = { online: boolean; visits: boolean };
export type Directory = { games?: Invitation[]; friends: Friend[]; incoming: Person[]; outgoing: Person[]; settings: Settings };
export type Action =
  | { op: "list" }
  | ({ op: "play"; tag: string } & Destination)
  | { op: "join_game" | "decline_game" | "cancel_game"; invitation: string }
  | { op: "leave_game" }
  | { op: "request" | "accept" | "decline" | "cancel" | "remove" | "visit"; tag: string }
  | ({ op: "settings" } & Settings);
export type Reply = Directory | Destination | { visit: string } | { error: string };
type View = { refreshedAt?: number; declined?: string; data?: Directory; pending?: Action; error?: string; stale?: boolean };

export function relation(data: Directory, tag: string) {
  if (data.friends.some(p => p.tag === tag)) return "friend";
  if (data.incoming.some(p => p.tag === tag)) return "incoming";
  if (data.outgoing.some(p => p.tag === tag)) return "outgoing";
  return "unknown";
}

export function onlineFirst(people: Friend[]) {
  return [...people].sort((a, b) => Number(b.online) - Number(a.online) ||
    a.displayName.localeCompare(b.displayName) || a.tag.localeCompare(b.tag));
}

// One instance per authenticated socket and account. Share the same list
// between the badge, profile actions and dialog without persisting it locally.
export class FriendSession {
  private view: View = {};
  private listeners = new Set<() => void>();
  private generation = 0;
  private active = false;
  private queued = false;
  private sequence = 0;
  private loading = false;
  private hosting = false;
  constructor(private socket: RealtimeSocket, readonly accountId: string) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  snapshot = () => this.view;
  private set(change: Partial<View>) {
    this.view = { ...this.view, ...change };
    this.listeners.forEach(fn => fn());
  }

  bind() {
    this.active = true;
    const clear = () => {
      this.generation++;
      this.hosting = this.loading = this.queued = false;
      this.set({ declined: undefined, data: undefined, pending: undefined, error: undefined, stale: true });
    };
    const decline = (id: string) => {
      const match = this.view.data?.games?.find(g => g.id === id && g.sent);
      if (this.hosting && match) this.set({ declined: match.tag });
    };
    this.socket.on(events.gameDeclined, decline);
    this.socket.on("disconnect", clear);
    this.socket.on(events.friendsChanged, this.refresh);
    this.refresh();
    return () => {
      this.active = false;
      this.socket.off(events.friendsChanged, this.refresh);
      this.socket.off(events.gameDeclined, decline);
      this.socket.off("disconnect", clear);
      clear();
    };
  }

  refresh = () => {
    if (!this.active || !this.socket.connected) return;
    if (this.loading || this.view.pending) {
      this.queued = true;
      return;
    }
    this.loading = true;
    const epoch = this.generation, seq = ++this.sequence;
    this.send({ op: "list" }, reply => {
      if (epoch !== this.generation) return;
      this.loading = false;
      if (seq === this.sequence) {
        if ("friends" in reply) this.set({ data: reply, refreshedAt: Date.now(), stale: false, error: this.view.stale ? undefined : this.view.error });
        else this.set({ stale: true, error: "error" in reply ? reply.error : "unavailable" });
      }
      this.flush();
    });
  };
  private flush() {
    if (!this.queued) return;
    this.queued = false;
    this.refresh();
  }
  clearDecline = () => this.set({ declined: undefined });
  clearError = () => this.set({ error: undefined });
  // Only a tab that sent an invite should clear that socket's invitations.
  leaveGame = () => {
    if (!this.hosting) return;
    this.hosting = false;
    this.set({ declined: undefined });
    if (this.socket.connected) this.send({ op: "leave_game" }, () => this.refresh());
  };

  act = (action: Exclude<Action, { op: "list" | "leave_game" }>,
    success?: (visit?: string, game?: Destination) => void, failed?: () => void) => {
    if (!this.active || this.view.pending || !this.socket.connected) return failed?.();
    const epoch = this.generation;
    this.sequence++;
    this.set({ pending: action, error: undefined });
    this.send(action, reply => {
      if (epoch !== this.generation) return;
      this.set({ pending: undefined });
      const target = action.op === "join_game" && "game" in reply && destination(reply.game, reply.arena);
      if (target) {
        this.queued = true;
        success?.(undefined, target);
      } else if ("friends" in reply && action.op !== "visit" && action.op !== "join_game") {
        if (action.op === "play") this.hosting = true;
        this.set({ data: reply, refreshedAt: Date.now(), stale: false, declined: undefined });
        success?.();
      } else if (action.op === "visit" && "visit" in reply && validInvite(reply.visit)) {
        success?.(reply.visit);
      } else {
        const error = "error" in reply ? reply.error : "unavailable";
        this.set({ error: error === "rate_limited" && action.op === "play" ? "play_cooldown" : error });
        failed?.();
        // A timeout may follow a committed mutation. Read it back, never replay.
        this.queued = true;
      }
      this.flush();
    });
  };
  private send(action: Action, done: (reply: Reply) => void) {
    this.socket.timeout(15000).emit(events.friendsRequest, { accountId: this.accountId, ...action },
      (err, reply) => done(err || !reply ? { error: "unavailable" } : reply));
  }
}
