import { tr } from "../../../i18n";
import { REALTIME_EVENTS as event, type RealtimeSocket } from "../../../realtime/protocol";
import type { PianoKeys, PianoStage } from "../../../world/types";
import type { Academy } from "../session";
import { Monitor, practice, type Practice } from "./practice";

type State = ReturnType<Academy["snapshot"]>;
export const spacing = 2.86;
// All clients number stations in the same order. Only mount the five
// nearest grands, even when the directory has hundreds of entries.
const layouts = new WeakMap<State, ReturnType<typeof layout>>();
export function row(state: State) {
  const cached = layouts.get(state);
  if (cached) return cached;
  const result = layout(state);
  layouts.set(state, result);
  return result;
}
function layout({ roster, listening, focus, xr }: State) {
  const me = (roster?.online && roster.id) || "";
  const ids = me ? [...new Set([...Object.keys(roster!.peers), me])].sort() : [me];
  const index = ids.indexOf(listening && ids.includes(listening) ? listening : me);
  const start = Math.max(0, Math.min(index - 2, ids.length - 5));
  const center = focus || xr || listening ? index : start + (Math.min(ids.length, 5) - 1) / 2;
  const visible = focus || xr ? [me] : ids.slice(start, start + 5);
  return { me, ids, index, visible, center, start: focus || xr ? index : start };
}
type Key = { midi: number; velocity: number; side: string; strike: number };
export class Feed {
  private last = 0;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private state: { active: Key[] } = { active: [] };
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  snapshot = () => this.state;
  accept({ seq, keys }: PianoKeys) {
    if (seq <= this.last) return;
    this.last = seq;
    clearTimeout(this.timer);
    this.state = {
      active: keys.map(([midi, v, strike]) => ({
        midi,
        velocity: Math.abs(v),
        strike,
        side: v < 0 ? "left" : "right",
      })),
    };
    if (keys.length) this.timer = setTimeout(() => this.clear(), 2600);
    this.listeners.forEach((f) => f());
  }
  clear() {
    clearTimeout(this.timer);
    if (this.state.active.length) {
      this.state = { active: [] };
      this.listeners.forEach((f) => f());
    }
  }
}

export function program(p: Practice): PianoStage {
  const { free, hand, demo } = p.snapshot();
  const title = free ? tr("Свободная игра") : p.piece.bwv ? "J. S. Bach · BWV " + p.piece.bwv : p.piece.title;
  return { hand: free ? "free" : hand, title: Array.from(title).slice(0, 96).join(""), demo };
}
export class Gallery {
  private monitor = new Monitor();
  private sounding = new Map<number, { strike: number; stop?: () => void }>();
  private feeds = new Map<string, Feed>();
  private seq = 0;
  constructor(private session: Academy) {}
  feed(id: string) {
    let channel = this.feeds.get(id);
    if (!channel) {
      channel = new Feed();
      channel.subscribe(() => this.mix(id));
      this.feeds.set(id, channel);
    }
    return channel;
  }
  private mix(id: string) {
    const { listening, mutedPiano, roster } = this.session.snapshot();
    if (
      (typeof document !== "undefined" && document.hidden) ||
      listening !== id ||
      mutedPiano ||
      !roster?.peers[id]?.piano
    )
      return;
    const active = this.feeds.get(id)?.snapshot().active ?? [];
    for (const [midi, v] of this.sounding) {
      if (!active.some((key) => key.midi === midi && key.strike === v.strike)) {
        v.stop?.();
        this.sounding.delete(midi);
      }
    }
    for (const { midi, velocity, strike } of active) {
      if (!this.sounding.has(midi)) this.sounding.set(midi, { strike, stop: this.monitor.play(midi, velocity) });
    }
  }
  private silence() {
    this.sounding.forEach((v) => v.stop?.());
    this.sounding.clear();
  }
  tune = (id?: string) => {
    const { roster } = this.session.snapshot();
    if (id === roster?.id) id = undefined;
    if (id && !roster?.peers[id]) return;
    const p = practice(this.session);
    this.silence();
    p.stop();
    p.spectating = !!id;
    if (id) this.monitor.enable();
    this.session.change({ listening: id, sharingPiano: false, mutedPiano: false, focus: false, notice: "" });
    if (id) this.mix(id);
  };
  mute = () => {
    const { listening, mutedPiano } = this.session.snapshot();
    if (!listening) return;
    this.silence();
    this.session.change({ mutedPiano: !mutedPiano });
    if (mutedPiano) {
      this.monitor.enable();
      this.mix(listening);
    }
  };
  bind(socket: RealtimeSocket) {
    const session = this.session,
      p = practice(session);
    let watched = "",
      stage = "",
      chord = "";
    const receive = (frame: PianoKeys & { id: string }) => {
      if (session.snapshot().roster?.peers[frame.id]?.piano) this.feeds.get(frame.id)?.accept(frame);
    };
    socket.on(event.pianoKeys, receive);
    const publish = (heartbeat = false) => {
      if (!socket.connected) return;
      const state = session.snapshot();
      const open = state.sharingPiano && state.roster?.online && !state.listening;
      const info = open ? program(p) : null;
      const name = info ? JSON.stringify(info) : "";
      if (stage !== name) {
        stage = name;
        socket.emit(event.pianoStage, { stage: info, seq: ++this.seq });
      }
      if (!open) {
        chord = "";
        return;
      }
      const keys = p.chord(),
        value = keys.length ? JSON.stringify(keys) : "";
      if (value !== chord || (heartbeat && keys.length)) {
        chord = value;
        socket.emit(event.pianoKeys, { seq: ++this.seq, keys });
      }
    };
    const update = () => {
      const state = session.snapshot();
      const { listening, roster, focus, xr } = state;
      if (listening && (!roster?.peers[listening] || !roster.online || focus || xr)) {
        this.tune();
        if (!roster?.peers[listening]) session.change({ notice: tr("Исполнитель вышел из зала") });
        return;
      }
      const { visible, me } = row(state);
      const ids = visible.filter((id) => id !== me);
      const next = ids.join(",");
      for (const [id, feed] of this.feeds) {
        if (!ids.includes(id) || !roster?.peers[id]?.piano) {
          if (listening === id) this.silence();
          feed.clear();
          if (!ids.includes(id)) this.feeds.delete(id);
        }
      }
      if (watched !== next && socket.connected) {
        watched = next;
        socket.emit(event.pianoWatch, { ids, seq: ++this.seq });
      }
      publish();
    };
    const hide = () => {
      if (document.hidden) this.silence();
    };
    document.addEventListener("visibilitychange", hide);
    const off = session.subscribe(update),
      notes = p.subscribe(() => publish());
    const beat = setInterval(() => publish(true), 950);
    update();
    return () => {
      off();
      notes();
      clearInterval(beat);
      document.removeEventListener("visibilitychange", hide);
      socket.off(event.pianoKeys, receive);
      if (socket.connected) {
        if (stage) socket.emit(event.pianoStage, { seq: ++this.seq, stage: null });
        if (watched) socket.emit(event.pianoWatch, { seq: ++this.seq, ids: [] });
      }
      this.silence();
      this.monitor.close();
      this.feeds.forEach((feed) => feed.clear());
      p.spectating = false;
      session.change({ listening: undefined, sharingPiano: false, mutedPiano: false });
    };
  }
}
export const gallery = (s: Academy) => s.gallery ?? (s.gallery = new Gallery(s));
