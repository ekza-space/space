import { homeAction } from "../my-space/model";
import { tr } from "../../i18n";
import { LIMIT, lookupProp, newPlacement, slot, type Placement } from "../props/catalog";
import { REALTIME_EVENTS as events, type RealtimeSocket } from "../../realtime/protocol";
import type { PlanetAction, PlanetInfo, PlanetResponse, Stroke } from "./model";

const localKey = "ekza.planet.trial.v1";
let memoryKey = "";
function pass() {
  if (memoryKey) return memoryKey;
  try {
    const saved = localStorage.getItem(localKey);
    if (saved && /^[a-f0-9]{32}$/.test(saved)) {
      memoryKey = saved;
      return memoryKey;
    }
  } catch {
    /* This visit can continue without storage. */
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  memoryKey = Array.from(bytes, (v) => v.toString(16).padStart(2, "0")).join("");
  try {
    localStorage.setItem(localKey, memoryKey);
  } catch {
    /* Session only. */
  }
  return memoryKey;
}

type Draft = { objects: Placement[]; selected: number; revision: number; history: Placement[][] };

type View = {
  layout: Placement[];
  draft?: Draft;
  connected: boolean;
  busy: boolean;
  panel?: "edit" | "view" | "furnish";
  notice: string;
  rooms: PlanetInfo[];
  room?: PlanetInfo;
  strokes: Stroke[];
  spawn: [number, number, number];
};
const errors: Record<string, string> = {
  login_required: tr("Sign in again to edit your space."),
  not_owner: tr("Only the owner can make changes."),
  invalid_home: tr("This invitation is unavailable. Ask your friend for the link again."),
  wrong_room: tr("Reconnect to your space and try again."),
  taken: tr("Someone just rented this planet. Choose another one."),
  one_room: tr("You can rent one planet at a time. Visit your studio to end the rental."),
  not_renter: tr("Your rental is no longer active."),
  conflict: tr("This room changed in another tab. Reopen it to see the latest version."),
  invalid_layout: tr("This arrangement cannot be saved. Check the room and try again."),
  license_required: tr("A prop needs a current Hub licence. Check your account or remove it."),
  invalid_art: tr("The drawing is too large. Undo a few strokes."),
  rate_limited: tr("Please wait a moment and try again."),
  storage: tr("Storage unavailable. Your changes have not been saved."),
};

// Furniture lives on a quarter-metre grid. Reserve the rotated footprint of
// each piece, allowing a rug under furniture but not under another rug.
function footprint(piece: Placement) {
  const item = lookupProp(piece.prop);
  if (!item) return;
  const [width, , depth] = item.size;
  const yaw = piece.turn * Math.PI / 4;
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  return { ...piece, rug: item.category === "Rugs", dx: 2 * (width * c + depth * s), dz: 2 * (depth * c + width * s) };
}

function fitDesignPiece(piece: Placement, layout: Placement[]) {
  const box = footprint(piece)!;
  const others = layout.map(footprint);
  const free = (x: number, z: number) => others.every(b => b && (
    b.rug !== box.rug || Math.abs(b.x - x) >= b.dx + box.dx || Math.abs(b.z - z) >= b.dz + box.dz
  ));
  if (free(piece.x, piece.z)) return piece;
  // The usual single-item picker falls back to the centre even if occupied.
  // Search for a nearby vacancy instead of stacking a whole design there.
  let best: Placement | undefined;
  let distance = Infinity;
  for (let z = -14; z <= 7; z++) {
    for (let x = -32; x <= 32; x++) {
      const d = (x - piece.x) ** 2 + (z - piece.z) ** 2;
      if (d >= distance || !free(x, z)) continue;
      distance = d;
      best = { ...piece, x, z };
    }
  }
  return best;
}

export class PlanetSession {
  readonly initialSpawn: View["spawn"] = [0, 1.5, 4];
  private view: View = {
    connected: false,
    busy: false,
    rooms: [],
    strokes: [],
    layout: [],
    notice: "",
    spawn: this.initialSpawn,
  };
  private listeners = new Set<() => void>();
  private socket?: RealtimeSocket;
  private readFailed = false;
  private generation = 0;
  private sequence = 0;
  private timeOffset = 0;
  private expiry?: ReturnType<typeof setTimeout>;
  private arrived = false;
  constructor(readonly id: number, readonly invite?: string, readonly visit = false) {}
  snapshot = () => this.view;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private set(change: Partial<View>) {
    this.view = { ...this.view, ...change };
    this.listeners.forEach((fn) => fn());
  }
  now = () => Date.now() + this.timeOffset;
  closeWall = () => this.set({ panel: undefined, draft: undefined, notice: "" });
  furnish = () => {
    const { room, layout, busy, connected } = this.view;
    if (!room?.mine || busy || !connected) return;
    this.set({
      panel: "furnish",
      notice: "",
      draft: { revision: room.revision, objects: layout, selected: -1, history: [] },
    });
  };
  select = (selected: number) => {
    const draft = this.view.draft;
    if (draft && !this.view.busy) this.set({ draft: { ...draft, selected } });
  };
  private arrange(objects: Placement[], selected: number, record = true) {
    const { draft, busy } = this.view;
    if (!draft || busy) return;
    const history = record ? [...draft.history.slice(-29), draft.objects] : draft.history;
    this.set({ draft: { ...draft, objects, selected, history }, notice: "" });
  }
  place = (id: string) => {
    const draft = this.view.draft;
    if (!draft) return;
    const item = newPlacement(id, draft.objects);
    if (item) this.arrange([...draft.objects, item], draft.objects.length);
  };
  addDesign(ids: string[]): string | undefined {
    const { draft, room, connected, busy } = this.view;
    if (!draft || !room?.mine || draft.revision !== room.revision || !connected || busy)
      return tr("This room changed. Close and reopen Furnish to reload.");
    if (!Array.isArray(ids) || !ids.length || ids.length + draft.objects.length > LIMIT)
      return tr("This design needs more room. Remove a piece and try again.");
    const objects = [...draft.objects];
    for (const id of ids) {
      const item = lookupProp(id);
      if (item?.license !== "CC0-1.0" || item.priceMinor !== 0)
        return tr("Designs can only include free CC0 furniture.");
      const initial = newPlacement(id, objects);
      const next = initial && fitDesignPiece(initial, objects);
      if (!next) return tr("This design needs more room. Remove a piece and try again.");
      objects.push(next);
    }
    this.arrange(objects, draft.objects.length);
  }
  change = (op: "rotate" | "remove" | "undo") => {
    const { draft, busy } = this.view;
    if (!draft || busy) return;
    const { selected, objects, history } = draft;
    if (op === "undo") {
      const previous = history[history.length - 1];
      if (previous)
        this.set({
          draft: { ...draft, selected: -1, objects: previous, history: history.slice(0, -1) },
          notice: "",
        });
      return;
    }
    if (!objects[selected]) return;
    if (op === "remove")
      this.arrange(
        objects.filter((_, i) => i !== selected),
        -1,
      );
    else
      this.arrange(
        objects.map((item, i) => (i === selected ? { ...item, turn: (item.turn + 1) % 8 } : item)),
        selected,
      );
  };
  move = (x: number, z: number, record: boolean) => {
    const { draft, busy } = this.view;
    if (!draft || busy) return false;
    const { objects, selected } = draft;
    const current = objects[selected],
      point = slot(x, z);
    if (!current || (current.x === point.x && current.z === point.z)) return false;
    this.arrange(
      objects.map((item, i) => (i === selected ? { ...item, ...point } : item)),
      selected,
      record,
    );
    return true;
  };
  saveLayout = () => {
    const { draft, room } = this.view;
    if (!draft || !room?.mine || draft.revision !== room.revision) return;
    this.send(
      { op: "furnish", id: this.id, revision: draft.revision, layout: draft.objects },
      this.closeWall,
    );
  };
  openWall = () => {
    const { room, connected, busy, strokes } = this.view;
    if (room?.mine && connected && !busy) this.set({ panel: "edit", notice: "" });
    else if (strokes.length) this.set({ panel: "view" });
  };
  arrive = (peers: ([number, number, number] | undefined)[]) => {
    if (this.arrived) return;
    this.arrived = true;
    if (!peers.length) return;
    // Players who have joined but have not sent a pose still take a place.
    const slots = [0, 2.2, -2.2, 4.4, -4.4];
    const count = slots.length * 3;
    for (let i = 0; i < count; i++) {
      const slot = (i + peers.length) % count;
      const x = slots[slot % slots.length];
      const z = 4 + 2.2 * Math.floor(slot / slots.length);
      if (peers.every((p) => !p || Math.hypot(p[0] - x, p[2] - z) > 1.9)) {
        this.set({ spawn: [x, 1.5, z] });
        return;
      }
    }
  };

  bind(socket: RealtimeSocket) {
    this.socket = socket;
    const online = () => {
      // Until the server confirms the new socket owns this home, keep
      // any in-progress draft local and disable saves.
      this.set({ connected: !this.invite, notice: "" });
      this.refresh();
    };
    const offline = () => {
      this.generation++;
      this.set({ connected: false, busy: false });
    };
    const changed = (id: number) => {
      if (id === this.id) this.refresh();
    };
    const visible = () => {
      if (!document.hidden && !this.view.busy) this.refresh();
    };
    const homeChanged = (invite: string) => {
      if (invite === this.invite) this.refresh();
    };
    if (this.invite) socket.on(events.homeChanged, homeChanged);
    else socket.on(events.planetChanged, changed);
    // In a studio the host rebinds only after the new room claim succeeds.
    if (!this.id) socket.on("connect", online);
    socket.on("disconnect", offline);
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(visible, this.id ? 60000 : 15000);
    if (socket.connected) online();
    return () => {
      offline();
      clearInterval(timer);
      clearTimeout(this.expiry);
      socket.off("connect", online);
      socket.off("disconnect", offline);
      if (this.invite) socket.off(events.homeChanged, homeChanged);
      else socket.off(events.planetChanged, changed);
      document.removeEventListener("visibilitychange", visible);
      this.socket = undefined;
    };
  }

  retry = () => {
    this.set({ notice: "" });
    this.refresh();
  };
  refresh = () => this.send(this.id ? { op: "open", id: this.id } : { op: "list" });
  rent = (id: number, done: () => void) => this.send({ op: "rent", id }, done);
  save = (revision: number, strokes: Stroke[]) =>
    this.send({ op: "paint", id: this.id, revision, strokes }, this.closeWall);
  release = (revision: number, done: () => void) => this.send({ op: "release", id: this.id, revision }, done);

  private send(action: PlanetAction, done?: () => void) {
    const socket = this.socket;
    if (!socket?.connected || (done && (!this.view.connected || this.view.busy))) return;
    const home = this.invite ? homeAction(this.invite, action) : undefined;
    if (this.invite && !home) return;
    const generation = this.generation,
      sequence = ++this.sequence;
    if (done) {
      this.readFailed = false;
      this.set({ busy: true, notice: "" });
    }
    const receive = (error: Error | null, reply?: PlanetResponse | { invite: string }) => {
      if (generation !== this.generation || (!done && sequence !== this.sequence)) return;
      if (done) this.set({ busy: false });
      if (error || !reply || "invite" in reply || "error" in reply) {
        this.readFailed = !done;
        const code = reply && "error" in reply ? reply.error : "";
        if (home && (code === "login_required" || code === "not_owner")) {
          const room = this.view.room;
          if (room) this.set({ room: { ...room, mine: false }, draft: undefined, panel: undefined });
        }
        this.set({ notice: errors[code] ?? (home
          ? tr("Could not open your space. Try again in a moment.")
          : tr("Could not reach the studios. Please retry.")) });
        if (done && ["taken", "one_room", "conflict", "not_renter"].includes(code)) this.refresh();
        return;
      }
      if (this.readFailed) {
        this.readFailed = false;
        this.set({ notice: "" });
      }
      this.timeOffset = reply.now - Date.now();
      if ("rooms" in reply) {
        this.set({ rooms: reply.rooms });
      } else if (
        reply.room.id === this.id &&
        (!this.view.room || reply.room.revision >= this.view.room.revision)
      ) {
        const { room, strokes } = reply;
        const closed =
          (this.view.panel === "view" && !strokes.length) || (!room.mine && (this.view.panel === "furnish" || (!!home && this.view.panel === "edit")));
        const panel = closed ? undefined : this.view.panel;
        this.set({
          connected: true,
          room,
          strokes,
          panel,
          draft: closed ? undefined : this.view.draft,
          layout: reply.layout ?? [],
        });
        clearTimeout(this.expiry);
        if (room.until)
          this.expiry = setTimeout(
            () => {
              // Keep an open editor alive for PNG export, never re-enable an expired wall.
              this.set({
                room: undefined,
                strokes: [],
                layout: [],
                draft: undefined,
                panel: this.view.panel === "edit" ? "edit" : undefined,
              });
              this.refresh();
            },
            Math.max(0, room.until - this.now()) + 100,
          );
      }
      done?.();
    };
    if (home) socket.timeout(8000).emit(events.homeRequest, home, receive);
    else socket.timeout(8000).emit(events.planetRequest, { key: pass(), action }, receive);
  }
}
