import { visibleGarden, approachPosition } from "./layout";
import type { XYZ } from "../academy/kit";
import { preferredStyle, type GardenStyle } from "./themes";
import { listing, readPublication, type Entry } from "./publications";
import { Education } from "../teachers/education";
import {
  initial,
  commit,
  grow,
  canGrow,
  readingPath,
  fork,
  importPlant,
  type Plant,
  type Grove,
} from "./forest";
import { persist, restore } from "./storage";
import { parseTree, maxBytes, type Exchange, type TreeDocument } from "./kepos/document.mjs";

type State = Grove & {
  ready: boolean;
  author?: string;
  publication?: string;
  guestTree?: Plant;
  page: number;
  entries: Entry[];
  more: boolean;
  loading: boolean;
  loadFailed: boolean;
  nearby?: string;
  arrival?: { revision: number; position: XYZ };
  shelf: boolean;
  style: GardenStyle;
  wide: boolean;
  unavailable?: boolean;
  open: boolean;
  typing: boolean;
  thirdPerson: boolean;
  draft: string;
  selected?: string;
  problem?: "import" | "limit" | "failed" | "rejected" | "cancelled";
  unsaved: boolean;
  waiting: boolean;
  importing: boolean;
};
export class Garden {
  readonly labels = new Map<string, HTMLButtonElement>();
  private listeners = new Set<() => void>();
  private state: State = {
    ...initial,
    page: 0,
    entries: [],
    more: false,
    loading: false,
    loadFailed: false,
    shelf: false,
    style: preferredStyle(null),
    wide: false,
    ready: false,
    open: false,
    typing: false,
    thirdPerson: true,
    draft: "",
    waiting: false,
    importing: false,
    unsaved: false,
  };
  constructor(
    private owner: string,
    readonly pool: Education,
    readonly navigate: (hash: string) => void,
  ) {}
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
  snapshot = () => this.state;
  set = (patch: Partial<State>) => {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  };
  get publication() {
    return this.state.publication;
  }
  get current() {
    if (this.publication) return this.state.guestTree;
    return this.state.plants.find((t) => t.key === this.state.active);
  }
  private revision = 0;
  private disposed = false;
  private writable = true;
  start = () => {
    this.disposed = false;
    let live = true;
    try {
      this.set({ style: preferredStyle(localStorage.getItem("ekza.kepos.style")) });
    } catch {
      /* Optional preference */
    }
    let connected = false;
    const connect = () => {
      const online = this.pool.snapshot().online;
      if (online && !connected) {
        connected = true;
        void this.page(this.state.page);
        if (this.publication && !this.current) this.read(this.publication);
      }
      connected = online;
    };
    const stopDirectory = this.pool.subscribe(connect);
    connect();
    restore(this.owner).then(
      (data) => {
        if (live) this.set({ ...data, ready: true });
      },
      () => {
        if (live) {
          this.writable = false;
          this.set({ ready: true, unsaved: true });
        }
      },
    );
    const stop = this.pool.subscribe(this.receive);
    const poll = setInterval(this.pool.refresh, 6500);
    return () => {
      live = false;
      this.disposed = true;
      stop();
      stopDirectory();
      ++this.loadToken;
      ++this.readToken;
      clearInterval(poll);
    };
  };
  changeStyle = (style: State["style"]) => {
    this.set({ style });
    try {
      localStorage.setItem("ekza.kepos.style", style);
    } catch {
      /* Optional preference */
    }
  };
  private loadToken = 0;
  private readToken = 0;
  page = async (page: number) => {
    if (!this.pool.snapshot().online || page < 0) return;
    const token = ++this.loadToken;
    this.set({ loading: true, loadFailed: false });
    try {
      const data = await listing(this.pool, false, page);
      if (this.disposed || token !== this.loadToken) return;
      if (!data.list.length && page > 0) {
        void this.page(0);
        return;
      }
      this.showPage(page, data.list, data.more);
    } catch {
      if (!this.disposed && token === this.loadToken) this.set({ loading: false, loadFailed: true });
    }
  };
  showPage = (page: number, entries: Entry[], more: boolean) => {
    ++this.loadToken;
    this.set({ entries, page, more, loading: false, loadFailed: false, nearby: undefined });
  };
  // Only a deliberate visit downloads text. A stale response must not
  // replace a different tree or the private collection on a rapid switch.
  private read(id: string) {
    const token = ++this.readToken;
    readPublication(this.pool, id)
      .then(({ doc, author }) => {
        if (!this.disposed && token === this.readToken)
          this.set({ guestTree: importPlant(doc, author), author, unavailable: false });
      })
      .catch(() => {
        if (!this.disposed && token === this.readToken) this.set({ unavailable: true });
      });
  }
  visit = (publication?: string) => {
    if (publication === this.publication) return;
    ++this.readToken;
    this.set({
      publication,
      guestTree: undefined,
      author: undefined,
      unavailable: false,
      open: true,
      typing: false,
      selected: undefined,
      shelf: false,
      problem: undefined,
    });
    if (publication && this.pool.snapshot().online) this.read(publication);
  };
  approachTree = (id: string) => {
    const plot = visibleGarden(this.state).plots.find((p) => p.key === id);
    if (!plot || this.locked) return;
    this.close();
    this.set({
      arrival: {
        revision: (this.state.arrival?.revision ?? 0) + 1,
        position: approachPosition(plot.position),
      },
      nearby: id,
    });
  };
  approach = (key?: string) => {
    if (this.state.nearby !== key) this.set({ nearby: key });
  };
  enter = (key?: string) => {
    if (this.locked) return;
    if (key && key === this.publication) {
      this.open();
      return;
    }
    if (key && this.state.entries.some((e) => e.id === key)) {
      this.navigate("#garden=" + key);
    } else if (key === "home" || (key && this.state.plants.some((p) => p.key === key))) {
      const next = key === "home" ? this.state.active : key;
      if (this.publication) this.navigate("#garden");
      if (next !== this.state.active) {
        this.save({ plants: this.state.plants, active: next });
        this.set({ draft: "" });
      }
      this.set({ open: true, selected: undefined, shelf: false });
    } else this.open();
  };
  browse = () => this.set({ shelf: true, open: true });
  copy = async () => {
    if (!this.publication || !this.current || this.locked) return;
    if (!this.writable) {
      this.set({ unsaved: true });
      return;
    }
    const next = commit(this.state, this.current);
    this.set({ importing: true });
    try {
      await persist(this.owner, next);
      if (!this.disposed) {
        this.set({ ...next, importing: false, draft: "" });
        this.navigate("#garden");
      }
    } catch {
      this.set({ unsaved: true, importing: false });
    }
  };
  private save(grove: Grove) {
    this.set(grove);
    if (!this.writable) return;
    const revision = ++this.revision;
    persist(this.owner, grove).then(
      () => {
        if (revision === this.revision) this.set({ unsaved: false });
      },
      () => this.set({ unsaved: true }),
    );
  }
  private get locked() {
    return !this.state.ready || this.state.waiting || this.state.importing;
  }
  private place(plant: Plant) {
    this.save(commit(this.state, plant));
    this.set({ problem: undefined, draft: "", selected: undefined, open: true });
  }
  open = () => this.set({ open: true, shelf: false });
  close = () => this.set({ open: false, typing: false, shelf: false });
  select = (key: string, turn?: string) => {
    if (this.locked || this.publication) return;
    const changed = key !== this.state.active;
    if (changed) this.save({ plants: this.state.plants, active: key });
    this.set({ selected: turn, open: true, problem: undefined, draft: changed ? "" : this.state.draft });
  };
  branch = (id: string) => {
    const p = this.current;
    if (this.locked || !p || !(id === "root" || p.doc.branches.some((b) => b.id === id))) return;
    if (this.publication) this.set({ guestTree: { ...p, branch: id }, selected: undefined });
    else this.place({ ...p, branch: id });
  };
  inspect = (turn: string) => {
    if (this.locked) return;
    const t = this.current?.doc.turns.find((t) => t.id === turn);
    if (t && this.current?.branch !== t.branch) this.branch(t.branch);
    this.set({ open: true, selected: turn, shelf: false });
  };
  fork = (turn: Exchange, quote: string) => {
    const p = this.current;
    if (this.locked || this.publication || !p) return;
    try {
      const draft = this.state.draft;
      this.place(fork(p, turn, quote));
      this.set({ draft });
    } catch {
      this.set({ problem: "limit" });
    }
  };
  remove = () => {
    if (this.locked || this.publication || !this.current) return;
    const plants = this.state.plants.filter((p) => p !== this.current);
    this.save({ active: plants[0]?.key ?? "", plants });
    this.set({ draft: "", selected: undefined, problem: undefined });
  };
  plant = (doc: TreeDocument) => {
    if (!this.locked && !this.publication) this.place(importPlant(doc));
  };
  import = async (file: File) => {
    if (this.locked || this.publication) return;
    this.set({ importing: true });
    try {
      if (file.size > maxBytes) throw Error();
      const doc = parseTree(await file.text());
      if (!this.disposed) this.place({ ...importPlant(doc), imported: true });
    } catch {
      this.set({ problem: "import", open: true });
    } finally {
      this.set({ importing: false });
    }
  };
  private pending?: { question: string; plant?: Plant; previous?: string };
  ask = () => {
    if (this.publication) return;
    const question = this.state.draft.trim();
    const status = this.pool.snapshot();
    if (
      this.locked ||
      !question ||
      question.length > 500 ||
      !status.stats?.mine ||
      status.progress !== "idle" ||
      status.until > Date.now()
    )
      return;
    if (!canGrow(this.current)) {
      this.set({ problem: "limit" });
      return;
    }
    this.set({ problem: undefined, waiting: true });
    const branch = readingPath(this.current);
    this.pool.askBranch(question, branch);
    this.pending = { plant: this.current, question, previous: status.turns.slice(-1)[0]?.id };
    this.receive();
  };
  private receive = () => {
    const p = this.pending,
      status = this.pool.snapshot();
    if (!p || status.progress !== "idle") return;
    this.pending = undefined;
    const reply = status.turns.slice(-1)[0];
    this.set({ waiting: false });
    if (!reply || reply.id === p.previous || reply.question !== p.question) {
      this.set({ problem: status.error || !status.online ? "failed" : "cancelled" });
      return;
    }
    if (reply.refused) {
      this.set({ problem: "rejected" });
      return;
    }
    try {
      const next = grow(p.plant, p.question, reply.answer);
      this.save(commit(this.state, next));
      this.set({ draft: "", selected: next.doc.turns.slice(-1)[0]?.id });
    } catch {
      this.set({ problem: "limit" });
    }
  };
}
