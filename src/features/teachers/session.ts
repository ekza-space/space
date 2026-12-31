import { Education } from "./education";
import type { Socket } from "socket.io-client";
import { language } from "../../i18n";
export type Topic = "agora" | "math" | "piano";
export type Turn = { id: number; question: string; answer: string };
type Lesson = { revision: number; turns: Turn[]; busy: boolean; online: boolean; presenting: boolean };
const empty: Lesson = { revision: -1, turns: [], busy: false, online: false, presenting: false };
type State = Lesson & {
  thirdPerson?: boolean;
  open: boolean;
  presenter: boolean;
  error: string;
  typing: boolean;
  example?: Turn;
};
export class Classroom {
  readonly education: Education;
  constructor(readonly topic: Topic) {
    this.education = new Education(topic);
  }
  private state: State = { ...empty, open: false, presenter: false, error: "", typing: false };
  private listeners = new Set<() => void>();
  private socket?: Socket;
  snapshot = () => this.state;
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  }
  switchCamera = () => this.set({ thirdPerson: !this.state.thirdPerson });
  open = (open = true) => this.set({ open, error: "", typing: false });
  typing = (typing: boolean) => this.set({ typing });
  preview = (example?: Turn) => this.set({ example, open: true });
  connect(socket: Socket) {
    this.socket = socket;
    const reset = () => this.set({ ...empty, presenter: false, error: "", typing: false });
    const sync = (lesson: Lesson) => {
      if (lesson.revision < this.state.revision) return;
      this.set({ ...lesson, ...(lesson.online ? { example: undefined } : {}) });
    };
    const presenter = (ok: boolean) => this.set({ presenter: ok, error: "", typing: false });
    const fail = (error: string) => this.set({ error });
    socket.on("lesson", sync).on("presenter", presenter).on("teacherError", fail).on("disconnect", reset);
    socket.connect();
    return () => {
      socket
        .off("lesson", sync)
        .off("presenter", presenter)
        .off("teacherError", fail)
        .off("disconnect", reset);
      socket.disconnect();
      this.socket = undefined;
      reset();
    };
  }
  command(op: "ask" | "pair" | "release" | "clear", value = "") {
    if (!this.socket?.connected) return this.set({ error: "offline" });
    this.set({ error: "" });
    this.socket.emit(
      "teacher",
      op === "ask"
        ? { op, question: value.trim(), language }
        : op === "pair"
          ? { op, pin: value.trim().toLowerCase() }
          : { op },
    );
  }
}
