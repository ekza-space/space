import type { Socket } from "socket.io-client";

type Phase = "off" | "invited" | "waiting" | "connecting" | "live" | "failed" | "denied";
type Signal = { table: number; epoch: number } & (
  | { kind: "state"; joined: [boolean, boolean] }
  | { kind: "offer" | "answer"; sdp: string }
);

// One instance per occupied seat. No media or external ICE request until
// the local click AND the server's acknowledgement of both players' consent.
export class TableVoice {
  constructor(
    private socket: Socket,
    private table: number,
    private white: boolean,
  ) {}
  private state = { phase: "off" as Phase, muted: false, blocked: false };
  private listeners = new Set<() => void>();
  snapshot = () => this.state;
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  private set(patch: Partial<typeof this.state>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  }
  private epoch = 0;
  private consent = false;
  private stream?: MediaStream;
  private audio?: HTMLAudioElement;
  private pc?: RTCPeerConnection;
  private ready?: Promise<void>;
  private gather?: ReturnType<typeof setTimeout>;
  private timer?: ReturnType<typeof setTimeout>;
  private emit(kind: string, sdp?: string) {
    if (this.socket.connected) this.socket.emit("voice", { table: this.table, kind, epoch: this.epoch, sdp });
  }
  private timeout(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.end("failed"), ms);
  }
  join = () => {
    if (this.consent) return;
    this.consent = true;
    this.set({ phase: "waiting" });
    this.emit("join");
    this.timeout(45000);
  };
  leave = () => this.end("off");
  private end(phase: Phase, notify = true) {
    const signal = this.consent || this.state.phase === "invited";
    this.consent = false;
    const pc = this.pc;
    this.pc = undefined;
    this.ready = undefined;
    clearTimeout(this.gather);
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    pc?.close();
    if (this.audio) {
      this.audio.pause();
      this.audio.srcObject = null;
      this.audio = undefined;
    }
    if (signal && notify) this.emit("leave");
    this.set({ phase, muted: false, blocked: false });
  }
  mute = () => {
    const muted = !this.state.muted;
    this.stream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
    this.set({ muted });
  };
  listen = async () => {
    const audio = this.audio;
    if (!audio) return;
    try {
      await audio.play();
      if (this.audio === audio) this.set({ blocked: false });
    } catch {
      if (this.audio === audio) this.set({ blocked: true });
    }
  };
  private async prepare(pc: RTCPeerConnection) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    if (this.pc !== pc) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        if (this.pc === pc) this.end("failed");
      };
      pc.addTrack(track, stream);
    }
    if (this.white) await this.describe(pc);
  }
  private async describe(pc: RTCPeerConnection) {
    // Bundle gathered candidates into one audio SDP per peer, never in club state.
    await pc.setLocalDescription();
    if (this.pc !== pc) return;
    // A blocked STUN server may leave gathering pending for ~40s, even
    // when both browsers already have usable local network candidates.
    const send = () => {
      if (this.pc !== pc || !pc.onicegatheringstatechange) return;
      clearTimeout(this.gather);
      pc.onicegatheringstatechange = null;
      const desc = pc.localDescription;
      if (desc?.sdp.includes("a=candidate:")) this.emit(desc.type, desc.sdp);
      else this.end("failed");
    };
    this.gather = setTimeout(send, 2500);
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === "complete") send();
    };
    if (pc.iceGatheringState === "complete") send();
  }
  private receive = async (msg: Signal) => {
    if (msg.table !== this.table || msg.epoch < this.epoch) return;
    let pc = this.pc;
    try {
      if (msg.kind === "state") {
        this.epoch = msg.epoch;
        const mine = msg.joined[this.white ? 0 : 1],
          other = msg.joined[this.white ? 1 : 0];
        if (!mine) {
          if (other && !this.consent) this.set({ phase: "invited" });
          else if (!other && (this.consent || this.state.phase === "invited")) this.end("off", false);
          return;
        }
        if (!other || !this.consent || pc) return;
        this.set({ phase: "connecting" });
        this.timeout(35000);
        pc = this.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
        const peer = pc;
        peer.ontrack = ({ track }) => {
          if (this.pc !== peer || track.kind !== "audio") return;
          this.audio = new Audio();
          this.audio.srcObject = new MediaStream([track]);
          void this.listen();
        };
        peer.onconnectionstatechange = () => {
          if (this.pc !== peer) return;
          if (peer.connectionState === "connected") {
            clearTimeout(this.timer);
            this.set({ phase: "live" });
          }
          if (peer.connectionState === "disconnected") this.timeout(8000);
          if (peer.connectionState === "failed" || peer.connectionState === "closed") this.end("failed");
        };
        this.ready = this.prepare(peer);
        await this.ready;
      } else if (
        pc &&
        this.consent &&
        msg.epoch === this.epoch &&
        msg.kind === (this.white ? "answer" : "offer")
      ) {
        await this.ready;
        if (this.pc !== pc) return;
        await pc.setRemoteDescription({ type: msg.kind, sdp: msg.sdp });
        if (this.pc === pc && !this.white) await this.describe(pc);
      }
    } catch (error) {
      if (this.pc === pc)
        this.end(error instanceof Error && error.name === "NotAllowedError" ? "denied" : "failed");
    }
  };
  private rejected = (table: number) => {
    if (this.table === table && this.consent) this.end("failed");
  };
  attach = () => {
    this.socket.on("voice", this.receive).on("voice-error", this.rejected).on("disconnect", this.leave);
    window.addEventListener("pagehide", this.leave);
    return () => {
      this.socket.off("voice", this.receive).off("voice-error", this.rejected).off("disconnect", this.leave);
      window.removeEventListener("pagehide", this.leave);
      this.leave();
    };
  };
}
