import { io } from "socket.io-client";
import { getSocketUrl } from "../../config/appConfig";

export type Metrics = {
  nodes: number;
  gpu: number;
  officialGpu: number;
  busy: number;
  waiting: number;
  cooling: number;
  unreported: number;
};
type State = { current?: Metrics; history: Metrics[]; panel: boolean };
export const digits = (n?: number) => (n === undefined ? "––" : String(n).padStart(2, "0"));

export class Facility {
  private state: State = { history: [], panel: false };
  private listeners = new Set<() => void>();
  snapshot = () => this.state;
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  }
  show = (panel: boolean) => this.set({ panel });
  reset = 0;
  touch = { x: 0, z: 0 };
  connect() {
    if (import.meta.env.MODE === "guest") return;
    // Public, read-only transport. No session token or user information.
    const host = getSocketUrl().replace(/\/$/, "");
    const s = io(host + "/education", {
      autoConnect: false,
      forceNew: true,
      transports: ["websocket", "polling"],
      tryAllTransports: true,
    });
    let last = 0;
    const stale = () => {
      last = 0;
      this.set({ current: undefined, history: [] });
    };
    const request = () => {
      if (last && performance.now() - last > 9000) stale();
      if (s.connected && !document.hidden) s.emit("education", { op: "facility" });
    };
    s.on("eduReady", request);
    s.on("eduFacility", (current: Metrics) => {
      last = performance.now();
      this.set({ current, history: [...this.state.history.slice(-29), current] });
    });
    s.on("disconnect", stale);
    s.connect();
    const timer = setInterval(request, 3000);
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      clearInterval(timer);
      s.removeAllListeners();
      s.disconnect();
    };
  }
}
