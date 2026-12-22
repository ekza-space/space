import { loadDraft, readTrail, STARTER, trailCode } from "./model";
import type { TrailSession } from "./session";

type Transport = (operation: object) => Promise<unknown>;
export type IslandSave = {
  room: number;
  code: string;
  revision: number;
  shareId: string | null;
  publishedCode: string | null;
};
type Cache = { code: string; revision: number; dirty: boolean };
type Phase = "device" | "loading" | "ready" | "pending" | "saving" | "offline" | "conflict" | "error";
type State = {
  linked: boolean;
  phase: Phase;
  items: IslandSave[];
  error?: string;
};
const initial: State = { linked: false, phase: "device", items: [] };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const validCode = (code: unknown): code is string =>
  typeof code === "string" && code.length === 68 && !!readTrail(code);
const validRoom = (room: unknown): room is number =>
  typeof room === "number" && Number.isInteger(room) && room >= 1 && room <= 9999999;

function parseSave(raw: unknown): IslandSave {
  const item = raw as IslandSave;
  if (!item || !validRoom(item.room) || !validCode(item.code) ||
      !Number.isSafeInteger(item.revision) || item.revision < 1 ||
      !(item.shareId === null && item.publishedCode === null ||
        typeof item.shareId === "string" && uuid.test(item.shareId) && validCode(item.publishedCode))) {
    throw new Error("Invalid island response");
  }
  return item;
}

export const liveId = (value: string) => {
  const id = value.trim().split("#trail=").pop()!;
  return id.startsWith("live-") && uuid.test(id.slice(5)) ? id.slice(5) : null;
};

export async function openPublished(request: Transport, shareId: string) {
  const result = await request({ action: "open", shareId }) as { code: string; room: number };
  if (!validRoom(result?.room) || !validCode(result?.code)) throw new Error("Invalid trail");
  return result.code;
}

const cacheKey = (id: string, room: string) => "ekza.trail.account.v1." + id + "." + room;
export function cachedIsland(id: string, room: string): Cache | undefined {
  try {
    const entry = JSON.parse(localStorage.getItem(cacheKey(id, room)) || "null");
    if (validCode(entry?.code) && Number.isSafeInteger(entry.revision) && entry.revision >= 0 &&
        typeof entry.dirty === "boolean") return entry;
  } catch { /* A missing cache never authorizes replacing the cloud version. */ }
}

// One writer per open editor. Every acknowledged stroke is first stored
// locally with its base revision. A failed or interrupted save can be
// replayed only after comparing that base to the newest cloud revision.
export class TrailCloud {
  private state = initial;
  private listeners = new Set<() => void>();
  private account?: string;
  private online = false;
  private epoch = 0;
  private revision = 0;
  private dirty = false;
  private timer?: ReturnType<typeof setTimeout>;
  private active = false;
  private loaded = false;
  private retry = 0;

  constructor(readonly session: TrailSession, private request: Transport) {}
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  get remote() { return this.state.items.find(t => t.room === Number(this.session.room)); }
  private set(change: Partial<State>) {
    this.state = { ...this.state, error: undefined, ...change };
    this.listeners.forEach(fn => fn());
  }

  private cache(board: string) {
    if (!this.account) return false;
    try {
      const entry: Cache = { revision: this.revision, code: trailCode(board), dirty: this.dirty };
      localStorage.setItem(cacheKey(this.account, this.session.room), JSON.stringify(entry));
      return true;
    } catch { return false; }
  }

  private saveLocal = (board: string) => {
    this.dirty = true;
    const stored = this.cache(board);
    if (this.state.phase !== "conflict" && !this.active) this.queue();
    return stored;
  };

  private bind(entry: Cache) {
    this.revision = entry.revision;
    this.dirty = entry.dirty;
    const board = readTrail(entry.code)!;
    this.session.switchDraft(board, this.saveLocal, !this.cache(board));
    this.set({ linked: true });
  }

  connect(id: string | undefined, online: boolean) {
    if (this.account === id && this.online === online) return;
    this.stop();
    this.online = online;
    if (this.account !== id) {
      if (this.state.linked) {
        const device = loadDraft(this.session.room);
        this.session.switchDraft(device.board, undefined, device.unavailable);
      }
      this.account = id;
      this.revision = 0;
      this.dirty = false;
      this.set(initial);
      const cached = id && cachedIsland(id, this.session.room);
      if (cached && this.session.canSwitch && !this.session.snapshot().canUndo) this.bind(cached);
    }
    if (id) void this.refresh();
  }
  stop() {
    this.epoch++;
    this.online = this.active = this.loaded = false;
    clearTimeout(this.timer);
  }

  private queue() {
    clearTimeout(this.timer);
    if (!this.online) { this.set({ phase: "offline" }); return; }
    this.set({ phase: "pending" });
    this.timer = setTimeout(() => void this.flush(), 1150);
  }

  // Retry temporary throttling, never a rejected write against a new base.
  private failure(error: unknown) {
    this.loaded = false;
    const status = (error as {status?: number})?.status;
    this.set({ phase: "error", error: status === 413 ? "Island limit reached." :
      status === 401 || status === 403 ? "Reconnect your Ekza account to sync." :
        "Cloud unavailable. Retry to sync." });
    if (this.online && (status === 429 || !status || status >= 500) && this.retry < 3) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.refresh(), 1600 * 2 ** this.retry++);
    }
  }

  async refresh() {
    if (!this.account || this.active) return;
    if (!this.online) { this.set({ phase: "offline" }); return; }
    const epoch = this.epoch;
    this.active = true;
    this.set({ phase: "loading" });
    try {
      const result = await this.request({ action: "list", accountId: this.account }) as { items: unknown[] };
      if (epoch !== this.epoch) return;
      if (!Array.isArray(result?.items) || result.items.length > 100) throw new Error("Invalid gallery");
      this.loaded = true;
      this.active = false;
      this.set({ items: result.items.map(parseSave) });
      const remote = this.remote;
      const same = remote?.code === trailCode(this.session.draft);
      if (this.state.linked) {
        if (this.dirty && !same) {
          if (this.revision !== (remote?.revision ?? 0)) this.set({ phase: "conflict" });
          else this.queue();
          return;
        }
        if (!remote || (!same && !this.session.canSwitch)) {
          this.set({ phase: "conflict" });
          return;
        }
        if (same) {
          this.dirty = false;
          this.revision = remote.revision;
          this.cache(this.session.draft);
        } else this.bind({ ...remote, dirty: false });
      } else if (remote && this.session.canSwitch && !this.session.snapshot().canUndo &&
          (same || this.session.draft === STARTER && this.session.snapshot().save === "new")) {
        this.bind({ ...remote, dirty: false });
      }
      this.retry = 0;
      this.set({ phase: "ready" });
    } catch (error) {
      if (epoch === this.epoch) { this.active = false; this.failure(error); }
    }
  }

  // An explicit choice resolves a conflicting island or imports a guest draft.
  choose(source: "cloud" | "device") {
    if (!this.account || !this.loaded || this.active || !this.session.canSwitch) return;
    const remote = this.remote;
    if (source === "cloud" && !remote) return;
    const code = source === "cloud" ? remote!.code : trailCode(this.session.draft);
    this.bind({ code, revision: remote?.revision ?? 0, dirty: remote?.code !== code });
    this.set({ phase: "ready" });
    if (this.dirty) void this.flush();
  }

  async flush(action: "save" | "publish" | "unpublish" = "save") {
    if (!this.online || !this.account || this.active || this.state.phase === "conflict" || !this.state.linked) return;
    if (action === "save" ? !this.dirty : this.dirty || !this.remote) return;
    if (!this.loaded) { await this.refresh(); return; }
    clearTimeout(this.timer);
    const epoch = this.epoch;
    const code = trailCode(this.session.draft);
    this.active = true;
    this.set({ phase: "saving" });
    try {
      const result = await this.request({
        action, accountId: this.account, room: Number(this.session.room), revision: this.revision,
        ...(action === "save" && { code }),
      }) as { item: unknown };
      if (epoch !== this.epoch) return;
      const item = parseSave(result?.item);
      if (item.room !== Number(this.session.room) || item.code !== code || item.revision < this.revision) {
        throw new Error("Mismatched cloud response");
      }
      this.active = false;
      this.retry = 0;
      this.revision = item.revision;
      this.dirty = code !== trailCode(this.session.draft);
      this.cache(this.session.draft);
      this.set({ phase: "ready", items: [item, ...this.state.items.filter(i => i.room !== item.room)] });
      if (this.dirty) this.queue();
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.active = false;
      if ((error as {status?: number})?.status === 409) await this.refresh();
      else this.failure(error);
    }
  }
}
