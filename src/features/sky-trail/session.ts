import { tr } from "../../i18n";
import {
  center, cellAt, commit, FINISH, historyFor, line, loadDraft, paint,
  readTrail, redo, saveDraft, starsOn, START, STARTER, TILE, tileAt, undo,
  type Tool, type TrailHistory,
} from "./model";

type View = {
  mode: "edit" | "play" | "won";
  tool: Tool;
  board: string;
  shared: boolean;
  save: "new" | "saved" | "failed";
  canUndo: boolean;
  canRedo: boolean;
  collected: number[];
  missing: boolean;
  elapsed: number;
  attempt: number;
  message: string;
};

export const firstTip = tr("Fill the glowing gap, then press Play");

// The HTML tools and the WebGL scene subscribe to the same short-lived
// session. No board data or private play poses enter the room save queue.
export class TrailSession {
  grid?: DOMRect;
  private listeners = new Set<() => void>();
  private history: TrailHistory;
  private writer?: (board: string) => boolean;
  private state: View;
  private stroke?: { last: number; seen: Set<number> };
  private started?: number;
  private starCount = 0;

  constructor(readonly room: string) {
    const draft = loadDraft(room);
    this.history = historyFor(draft.board);
    this.state = {
      board: draft.board, mode: "edit", shared: false, tool: "path",
      save: draft.unavailable ? "failed" : draft.board === STARTER ? "new" : "saved",
      canUndo: false, canRedo: false,
      collected: [], missing: false, elapsed: 0, attempt: 0,
      message: "",
    };
  }

  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => { this.listeners.delete(callback); };
  };
  snapshot = () => this.state;
  get draft() { return this.history.board; }
  get canSwitch() { return !this.stroke && (this.state.shared || this.state.mode === "edit"); }
  // Keep the shared preview separate from the draft underneath it. Changing
  // accounts must never carry the previous account's undo stack across.
  switchDraft(board: string, writer?: (board: string) => boolean, failed = false) {
    this.end();
    this.writer = writer;
    this.history = historyFor(board);
    this.emit({
      canUndo: false, canRedo: false,
      save: failed ? "failed" : writer || board !== STARTER ? "saved" : "new",
      ...(this.state.shared ? {} : {
        board, mode: "edit", collected: [], missing: false, message: "",
      }),
    });
  }
  private emit(change: Partial<View>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private apply(history: TrailHistory) {
    this.history = history;
    this.emit({
      board: history.board, shared: false, mode: "edit", message: "",
      save: (this.writer ? this.writer(history.board) : saveDraft(this.room, history.board)) ? "saved" : "failed",
      canUndo: !!history.before.length, canRedo: !!history.after.length,
      collected: [], missing: false,
    });
  }

  get editable() { return this.state.mode === "edit" && !this.state.shared; }
  tool(tool: Tool) {
    if (!this.editable) return;
    this.end();
    this.emit({ tool, message: "" });
  }

  begin(index: number) {
    if (!this.editable || index < 0) return;
    this.end();
    this.stroke = { last: -1, seen: new Set() };
    this.extend(index);
  }
  extend(index: number) {
    const stroke = this.stroke;
    if (!stroke || stroke.last === index) return;
    if (index < 0) { stroke.last = -1; return; }
    let board = this.state.board;
    for (const i of line(stroke.last, index)) {
      if (stroke.seen.has(i)) continue;
      stroke.seen.add(i);
      board = paint(board, i, this.state.tool);
    }
    stroke.last = index;
    const locked = index === FINISH || index === START;
    this.emit({ board, message: locked ? tr("Start and finish stay fixed") : "" });
  }
  end = () => {
    if (!this.stroke) return;
    this.stroke = undefined;
    if (this.history.board !== this.state.board) this.apply(commit(this.history, this.state.board));
  };
  undo() {
    if (!this.editable) return;
    this.end();
    if (this.history.before.length) this.apply(undo(this.history));
  }
  redo() {
    if (!this.editable) return;
    this.end();
    if (this.history.after.length) this.apply(redo(this.history));
  }
  replace(board: string) {
    this.end();
    this.apply(commit(this.history, board));
  }
  preview(code: string) {
    const board = readTrail(code);
    if (!board) {
      this.emit({ message: tr("Invalid trail link. Your island is unchanged.") });
      return false;
    }
    this.end();
    this.emit({ board, mode: "edit", shared: true, message: "", collected: [], missing: false });
    return true;
  }
  mine() {
    this.emit({ board: this.history.board, mode: "edit", shared: false, message: "", collected: [], missing: false });
  }

  play() {
    this.end();
    this.starCount = starsOn(this.state.board).length;
    this.started = undefined;
    this.emit({ mode: "play", attempt: this.state.attempt + 1, missing: false, message: "", elapsed: 0, collected: [] });
  }
  edit() {
    this.emit({ mode: "edit", collected: [], missing: false, message: "" });
  }

  // Use the live physics position, including altitude. Running underneath
  // a raised star, falling or jumping over the ring cannot complete a run.
  visit([x, y, z]: [number, number, number], now: number) {
    if (this.state.mode !== "play") return;
    const i = cellAt(x, z);
    if (this.started === undefined && i !== START) this.started = now;
    const tile = tileAt(this.state.board, i);
    if (tile) {
      const [cx, top, cz] = center(i, tile.height);
      if (Math.hypot(x - cx, z - cz) <= TILE * .48 && y >= top + .95 && y <= top + 2.9) {
        if (tile.item === "star" && !this.state.collected.includes(i)) {
          this.emit({ collected: [...this.state.collected, i], missing: false });
        }
        if (i === FINISH) {
          if (this.state.collected.length === this.starCount) {
            this.emit({ mode: "won", elapsed: Math.max(0, now - (this.started ?? now)), missing: false });
          } else if (!this.state.missing) this.emit({ missing: true });
          return;
        }
      }
    }
    if (this.state.missing) this.emit({ missing: false });
  }
}
