import { readPublication } from "./publications";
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
  private listeners = new Set<() => void>();
  private state: State = {
    ...initial,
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
    readonly publication: string | undefined,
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
  get current() {
    return this.state.plants.find((t) => t.key === this.state.active);
  }
  private revision = 0;
  private disposed = false;
  private writable = true;
  start = () => {
    this.disposed = false;
    let live = true;
    if (this.publication) {
      const key = this.publication;
      let requested = false;
      const load = () => {
        if (requested || !this.pool.snapshot().online) return;
        requested = true;
        readPublication(this.pool, key)
          .then(({ doc, author }) => {
            if (!live) return;
            const plant = importPlant(doc);
            this.set({ ...commit(initial, plant), author, ready: true, open: true });
          })
          .catch(() => {
            if (live) this.set({ unavailable: true, open: true });
          });
      };
      const stop = this.pool.subscribe(load);
      this.set({ open: true });
      load();
      return () => {
        live = false;
        this.disposed = true;
        stop();
      };
    }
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
      clearInterval(poll);
    };
  };
  copy = async () => {
    if (!this.publication || !this.current || this.locked) return;
    const plant = this.current;
    this.set({ importing: true });
    try {
      const local = await restore(this.owner);
      if (this.disposed) return;
      await persist(this.owner, commit(local, plant));
      if (!this.disposed) this.navigate("#garden");
    } catch {
      this.set({ unsaved: true, importing: false });
    }
  };
  private save(grove: Grove) {
    if (this.publication) {
      this.set(grove);
      return;
    }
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
  open = () => this.set({ open: true });
  close = () => this.set({ open: false, typing: false });
  select = (key: string, turn?: string) => {
    if (this.locked || this.publication) return;
    const changed = key !== this.state.active;
    if (changed) this.save({ plants: this.state.plants, active: key });
    this.set({ selected: turn, open: true, problem: undefined, draft: changed ? "" : this.state.draft });
  };
  branch = (id: string) => {
    const p = this.current;
    if (this.locked || !p || !(id === "root" || p.doc.branches.some((b) => b.id === id))) return;
    this.place({ ...p, branch: id });
  };
  inspect = (turn: string) => {
    if (this.locked) return;
    const t = this.current?.doc.turns.find((t) => t.id === turn);
    if (t && this.current?.branch !== t.branch) this.branch(t.branch);
    this.set({ open: true, selected: turn });
  };
  fork = (turn: Exchange, quote: string) => {
    const p = this.current;
    if (this.locked || !p) return;
    try {
      this.place(fork(p, turn, quote));
    } catch {
      this.set({ problem: "limit" });
    }
  };
  remove = () => {
    if (this.locked || !this.current) return;
    const plants = this.state.plants.filter((p) => p !== this.current);
    this.save({ active: plants[0]?.key ?? "", plants });
    this.set({ draft: "", selected: undefined, problem: undefined });
  };
  plant = (doc: TreeDocument) => {
    if (!this.locked) this.place(importPlant(doc));
  };
  import = async (file: File) => {
    if (this.locked || this.publication) return;
    this.set({ importing: true });
    try {
      if (file.size > maxBytes) throw Error();
      const doc = parseTree(await file.text());
      if (!this.disposed) this.place(importPlant(doc));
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
