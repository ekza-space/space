import type { Usage } from "./usage";
import type { Socket } from "socket.io-client";
import { language } from "../../i18n";
import type { Topic } from "./session";

export type Mode = "private" | "temporary" | "public";
export type Listing = {
  topic: Topic;
  page: number;
  mine: boolean;
  more: boolean;
  entries: {
    id: string;
    title: string;
    author: string;
    live: boolean;
    public: boolean;
    size: number;
    updated: number;
  }[];
};
export type Document = {
  id: string;
  mine: boolean;
  public: boolean;
  author: string;
  live: boolean;
  replies: { n: number; question: string; answer: string; official: boolean }[];
};
type Score = { models?: Usage[]; name: string; points: number; tokens: number };
type Reply = {
  model?: string | null;
  id: string;
  question: string;
  answer: string;
  tokens: number;
  official: boolean;
  eligible: boolean;
  thread?: string;
  refused?: boolean;
  credited?: boolean;
};
type Stats = {
  topic: Topic;
  waiting: number;
  official: number;
  community: number;
  mine: Score | null;
  top: Score[];
  owned: number;
  pending: number;
  registered: number;
  warnings: number;
  blocked: number;
};
type State = {
  stats?: Stats;
  mode: Mode;
  until: number;
  progress: "queued" | "retry" | "running" | "idle";
  error: string;
  notice?: boolean;
  turns: Reply[];
  draft: string;
  community: boolean;
  online: boolean;
};
const empty: State = {
  mode: "private",
  until: 0,
  progress: "idle",
  error: "",
  turns: [],
  draft: "",
  community: false,
  online: false,
};

export class Education {
  private socket?: Socket;
  private switching = false;
  identityChanged() {
    if (!this.socket?.connected || !this.state.online) return;
    this.switching = true;
    this.state = empty;
    this.listeners.forEach((cb) => cb());
    this.send("forget");
  }
  private state = empty;
  private listeners = new Set<() => void>();
  constructor(readonly topic: Topic | "garden") {}
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  snapshot = () => this.state;
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  }
  private send(op: string, data: Record<string, unknown> = {}) {
    if (!this.socket?.connected) {
      this.set({ error: "offline", progress: "idle" });
      return;
    }
    this.socket.emit("education", { op, ...data });
  }
  connect(socket: Socket) {
    this.socket = socket;
    const reset = () => {
      this.switching = false;
      this.set({ ...empty, stats: undefined, notice: undefined });
    };
    const ready = () => {
      this.set({ online: true });
      this.refresh();
    };
    const stats = (stats: Stats) => {
      if (!this.switching && stats.topic === this.topic)
        this.set({ stats, until: stats.blocked ? Date.now() + stats.blocked * 1000 : 0 });
    };
    const progress = (progress: State["progress"]) => {
      if (!this.switching) this.set({ progress });
      else if (progress === "idle") {
        this.switching = false;
        ready();
      }
    };
    const error = (error: string) => {
      this.set({ error, progress: "idle" });
    };
    const linked = (notice: boolean) => {
      if (this.switching) return;
      this.set({ notice, error: "" });
      this.refresh();
    };
    const reply = (msg: Reply) => {
      if (this.switching) return;
      this.set({
        progress: "idle",
        draft: "",
        turns: [...this.state.turns.slice(-5), msg],
        error: !msg.thread && !msg.refused && this.state.mode !== "temporary" ? "storage" : "",
      });
      this.refresh();
    };
    const thanks = ({ id, credited }: { id: string; credited: boolean }) => {
      this.set({
        turns: this.state.turns.map((t) => (t.id === id ? { ...t, eligible: false, credited } : t)),
      });
      this.refresh();
    };
    socket
      .on("eduReady", ready)
      .on("eduStats", stats)
      .on("eduProgress", progress)
      .on("eduReply", reply)
      .on("eduThanks", thanks)
      .on("eduLinked", linked)
      .on("eduError", error)
      .on("disconnect", reset);
    socket.connect();
    return () => {
      socket
        .off("eduReady", ready)
        .off("eduStats", stats)
        .off("eduProgress", progress)
        .off("eduReply", reply)
        .off("eduThanks", thanks)
        .off("eduLinked", linked)
        .off("eduError", error)
        .off("disconnect", reset);
      socket.disconnect();
      this.socket = undefined;
      reset();
    };
  }
  browse(mine: boolean, page: number, update: (value: Listing) => void) {
    const socket = this.socket;
    const accept = (list: Listing) => {
      if (list.mine === mine && list.page === page && list.topic === this.topic) update(list);
    };
    const load = () => this.send("browse", { topic: this.topic, mine, page });
    socket?.on("eduList", accept);
    load();
    const timer = setInterval(load, 5000);
    return () => {
      clearInterval(timer);
      socket?.off("eduList", accept);
    };
  }
  read(id: string, update: (value: Document | null) => void) {
    const socket = this.socket;
    let replies: Document["replies"] = [];
    const load = () => this.send("read", { topic: this.topic, id, after: replies.length });
    const accept = (data: { id: string; doc: Document | null; after: number; live: boolean }) => {
      if (id !== data.id || data.after !== replies.length) return;
      if (!data.doc) {
        update(null);
        return;
      }
      replies = [...replies, ...data.doc.replies];
      update({ ...data.doc, live: data.live, replies });
    };
    const deleted = (value: string) => {
      if (value === id) {
        update(null);
        if (this.state.turns.some((t) => t.thread === id)) this.forget();
      }
    };
    socket?.on("eduRead", accept).on("eduDeleted", deleted);
    load();
    const timer = setInterval(load, 3000);
    return () => {
      clearInterval(timer);
      socket?.off("eduRead", accept).off("eduDeleted", deleted);
    };
  }
  remove = (id: string) => this.send("delete", { id });
  visibility = (mode: Mode) => {
    if (this.state.turns.length || this.state.progress !== "idle") return;
    this.set({ mode, community: mode === "public" ? false : this.state.community });
  };
  refresh = () => {
    if (this.socket?.connected) this.send("stats", { topic: this.topic });
  };
  edit = (draft: string) => this.set({ draft, error: "" });
  forget = () => {
    this.set({ turns: [], mode: "private", draft: "", error: "", progress: "idle" });
    this.send("forget");
  };
  consent = (community: boolean) => {
    // The garden sends an explicit reading path with every request.
    if (this.topic !== "garden") this.forget();
    this.set({ community });
  };
  cancel = () => this.send("cancel");
  ask = () => this.submit();
  async grove<T>(request: Record<string, unknown>):Promise<T> {
    if (this.topic !== "garden" || !this.socket?.connected || this.switching) throw Error("offline");
    const result = await this.socket.timeout(12000).emitWithAck("grove", request);
    if (!result?.ok) throw Error(result?.error || "invalid");
    return result.value;
  }
  askBranch(question: string, branch: { question: string; answer: string }[]) {
    if (this.topic !== "garden") return;
    this.set({ mode: "temporary", draft: question });
    this.submit(branch);
  }
  private submit(branch?: { question: string; answer: string }[]) {
    if (this.state.until > Date.now() || !this.state.draft.trim() || this.state.progress !== "idle") return;
    this.set({ progress: "queued", error: "" });
    this.send("ask", {
      question: this.state.draft.trim(),
      topic: this.topic,
      language,
      community: this.state.community,
      mode: this.state.mode,
      ...(branch ? { branch } : {}),
    });
  }
  thank = (id: string) => this.send("thanks", { id });
  link = (code: string, remember = false) => {
    this.set({ error: "", notice: undefined });
    this.send("link", { remember, topic: this.topic, code: code.trim().toLowerCase() });
  };
  withdraw = () => this.send("withdraw");
}
