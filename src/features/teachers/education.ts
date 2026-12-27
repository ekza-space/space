import type { Socket } from "socket.io-client";
import { language } from "../../i18n";
import type { Topic } from "./session";

type Score = { name: string; points: number; tokens: number };
type Reply = {
  id: string;
  question: string;
  answer: string;
  tokens: number;
  official: boolean;
  eligible: boolean;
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
};
type State = {
  stats?: Stats;
  progress: "queued" | "retry" | "running" | "idle";
  error: string;
  notice?: boolean;
  turns: Reply[];
  draft: string;
  community: boolean;
  online: boolean;
};
const empty: State = { progress: "idle", error: "", turns: [], draft: "", community: false, online: false };

export class Education {
  private socket?: Socket;
  private state = empty;
  private listeners = new Set<() => void>();
  constructor(readonly topic: Topic) {}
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
    const reset = () => this.set({ ...empty, stats: undefined, notice: undefined });
    const ready = () => {
      this.set({ online: true });
      this.refresh();
    };
    const stats = (stats: Stats) => {
      if (stats.topic === this.topic) this.set({ stats });
    };
    const progress = (progress: State["progress"]) => this.set({ progress });
    const error = (error: string) => {
      this.set({ error, progress: "idle" });
    };
    const linked = (notice: boolean) => {
      this.set({ notice, error: "" });
      this.refresh();
    };
    const reply = (msg: Reply) => {
      this.set({ progress: "idle", draft: "", error: "", turns: [...this.state.turns.slice(-5), msg] });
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
  refresh = () => {
    if (this.socket?.connected) this.send("stats", { topic: this.topic });
  };
  edit = (draft: string) => this.set({ draft, error: "" });
  forget = () => {
    this.set({ turns: [], draft: "", error: "", progress: "idle" });
    this.send("forget");
  };
  consent = (community: boolean) => {
    this.forget();
    this.set({ community });
  };
  cancel = () => this.send("cancel");
  ask = () => {
    if (!this.state.draft.trim() || this.state.progress !== "idle") return;
    this.set({ progress: "queued", error: "" });
    this.send("ask", {
      question: this.state.draft.trim(),
      topic: this.topic,
      language,
      community: this.state.community,
    });
  };
  thank = (id: string) => this.send("thanks", { id });
  link = (code: string) => {
    this.set({ error: "", notice: undefined });
    this.send("link", { topic: this.topic, code: code.trim().toLowerCase() });
  };
  withdraw = () => this.send("withdraw");
}
