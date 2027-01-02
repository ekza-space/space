import { REALTIME_EVENTS as events, type RealtimeSocket } from "../../realtime/protocol";
import { validInvite } from "../my-space/model";

export type Person = { tag: string; displayName: string; handle: string };
export type Friend = Person & { online: boolean; canVisit: boolean };
type Settings = { online: boolean; visits: boolean };
export type Directory = { friends: Friend[]; incoming: Person[]; outgoing: Person[]; settings: Settings };
export type Action =
  | { op: "list" }
  | { op: "request" | "accept" | "decline" | "cancel" | "remove" | "visit"; tag: string }
  | ({ op: "settings" } & Settings);
export type Reply = Directory | { visit: string } | { error: string };
type View = { data?: Directory; pending?: Action; error?: string; stale?: boolean };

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
      this.loading = this.queued = false;
      this.set({ data: undefined, pending: undefined, error: undefined, stale: true });
    };
    this.socket.on("disconnect", clear);
    this.socket.on(events.friendsChanged, this.refresh);
    this.refresh();
    return () => {
      this.active = false;
      this.socket.off(events.friendsChanged, this.refresh);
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
        if ("friends" in reply) this.set({ data: reply, stale: false, error: this.view.stale ? undefined : this.view.error });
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
  clearError = () => this.set({ error: undefined });
  act = (action: Exclude<Action, { op: "list" }>, success?: (visit?: string) => void) => {
    if (!this.active || this.view.pending || !this.socket.connected) return;
    const epoch = this.generation;
    this.sequence++;
    this.set({ pending: action, error: undefined });
    this.send(action, reply => {
      if (epoch !== this.generation) return;
      this.set({ pending: undefined });
      if ("friends" in reply && action.op !== "visit") {
        this.set({ data: reply, stale: false });
        success?.();
      } else if (action.op === "visit" && "visit" in reply && validInvite(reply.visit)) {
        success?.(reply.visit);
      } else {
        this.set({ error: "error" in reply ? reply.error : "unavailable" });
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
