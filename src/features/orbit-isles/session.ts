import { tr } from "../../i18n";
import type { SandboxSync } from "./sandbox";
import { type DraftFormat } from "../sky-trail/cloud";
import {
  decode, encode, index, materials, overlaps, protectedCell, protectedLanding, seedCode, UNIT,
  SPAWN, terrain, validSlot, VOLUME, LIMIT, type XYZ,
} from "./model";

export const key = (slot: number) => "ekza.isles.local.v1." + slot;
export const worldFormat: DraftFormat = {
  prefix: "ekza.isles.account.v1.", slots: 3, starter: seedCode,
  read: (code,slot) => decode(code,slot) ? code : null,
  encode: board => board,
  load(room) {
    const slot = Number(room);
    try {
      const code = localStorage.getItem(key(slot));
      if (!code || decode(code,slot)) return { board: code || seedCode(slot), unavailable: false };
    } catch { /* Private browsing can deny storage. */ }
    return { board: seedCode(slot), unavailable: true };
  },
};

export const SANDBOX = "#world=3";
export const PERSONAL_CANVAS = "#world=3.mine";

export function parseWorld(hash: string) {
  if (hash === PERSONAL_CANVAS) return { slot: 3, link: "" };
  const match = /^#world=([123])(?:\.(.+))?$/.exec(hash);
  if (!match) return null;
  const slot = Number(match[1]), link = match[2] || "";
  return { slot, link };
}
export function worldPath(slot: number, link = "") {
  return "#world=" + slot + (link ? "." + link : "");
}

// Snapshot previews of slot 3 return to the private canvas. A cleaned-up
// URL must never silently switch visitors into the public world.
export function personalWorldPath(slot: number, link = "") {
  return slot === 3 && !link ? PERSONAL_CANVAS : worldPath(slot, link);
}

type View = {
  sandbox?: SandboxSync;
  paused: boolean;
  selected: number;
  board: Uint8Array;
  changes: number;
  save: "new" | "saved" | "failed";
  shared: boolean;
  canUndo: boolean;
  canRedo: boolean;
  spawn: number;
  message: string;
};

export class WorldSession {
  readonly room: string;
  private base: Uint8Array;
  private state: View;
  private listeners = new Set<() => void>();
  private before: string[] = [];
  private after: string[] = [];
  private writer?: (code: string) => boolean;
  private copy?: string;
  private changes = new Map<number,number>();
  private code: string;
  player: XYZ = [...SPAWN];
  private arrived = false;
  private landing?: { x: number; z: number; position: XYZ };

  // Neighbouring columns can contain holes or buildings in a personal save.
  // Fall recovery must also stay safe if a player edits the arrival point.
  private safeLanding(x: number, z: number) {
    const { board } = this.state;
    for (let column = Math.floor(x); column <= Math.ceil(x); column++) {
      if (!board[index(column, 3, z)] || [4, 5, 6].some(y => board[index(column, y, z)])) return false;
    }
    return true;
  }
  get spawnPosition(): XYZ {
    const pad = this.landing;
    return pad && this.safeLanding(pad.x, pad.z) ? pad.position : SPAWN;
  }
  arrive = (peers: (XYZ | undefined)[]) => {
    if (this.arrived || this.copy) return;
    this.arrived = true;
    if (!peers.length || Math.hypot(this.player[0] - SPAWN[0], this.player[2] - SPAWN[2]) > 0.25) return;
    // The join snapshot can contain earlier arrivals awaiting their first pose.
    // Space Orbit's arms apart while keeping the nearest friend in portrait view.
    const columns = [0, 1.5, -1.5, 3, -3];
    const count = columns.length * 3;
    for (let i = 0; i < count; i++) {
      const spot = (peers.length + i) % count;
      const x = columns[spot % columns.length], z = 5 - 2 * Math.floor(spot / columns.length);
      if (!this.safeLanding(x, z)) continue;
      if (peers.some(p => p && Math.hypot(p[0] - x * UNIT, p[2] - z * UNIT) < 2)) continue;
      this.landing = { x, z, position: [x * UNIT, SPAWN[1], z * UNIT] };
      this.home();
      break;
    }
  };
  get draft() { return this.code; }
  get canSwitch() { return true; }
  set paused(value: boolean) { if (this.state.paused !== value) this.emit({paused:value}); }

  constructor(readonly slot: number, readonly publicSandbox = false) {
    if (!validSlot(slot)) throw Error(tr("Unknown world"));
    this.room=String(slot);
    this.base = terrain(slot);
    if (publicSandbox && slot !== 3) throw Error(tr("Invalid Sandbox slot"));
    // A public visit must never load or publish the local owner's draft.
    const loaded = publicSandbox ? { board: seedCode(slot), unavailable: false } : worldFormat.load(this.room);
    this.code=loaded.board;
    this.changes=decode(this.code,slot)!;
    this.state={
      sandbox: publicSandbox ? { phase: "loading" } : undefined,
      board: this.materialize(this.changes), changes: this.changes.size,
      save: loaded.unavailable ? "failed" : this.changes.size ? "saved" : "new",
      spawn: 0, selected: 2, paused:false, shared: false, canUndo:false, canRedo:false, message:"",
    };
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  snapshot = () => this.state;
  private emit(value: Partial<View>) {
    this.state = {...this.state,...value};
    this.listeners.forEach(fn=>fn());
  }
  private materialize(changes: Map<number,number>) {
    const map=this.base.slice();
    changes.forEach((value,id)=>{map[id]=value;});
    return map;
  }
  private render(reset = false) {
    const map = this.materialize(this.copy ? decode(this.copy,this.slot)! : this.changes);
    this.emit({
      board:map, changes:this.changes.size, canUndo:!!this.before.length, canRedo:!!this.after.length,
      shared:!!this.copy, message:"", spawn:this.state.spawn+Number(reset),
    });
  }
  updateSandbox(sandbox: SandboxSync, changes?: Map<number, number>) {
    if (!this.publicSandbox) return;
    if (!changes) {
      this.emit({ sandbox });
      return;
    }
    this.changes = changes;
    const board = this.materialize(changes);
    // A player can stand in a cell that another guest has just filled.
    const trapped = board.some((value, i) => value && !this.state.board[i] && overlaps(i, this.player));
    this.emit({ sandbox, board, changes: changes.size, spawn: this.state.spawn + Number(trapped) });
  }
  switchDraft(code: string, writer?: (code:string)=>boolean, failed=false) {
    if (this.publicSandbox) return;
    const changes=decode(code,this.slot);
    if (!changes) return;
    this.writer=writer;
    this.before=[]; this.after=[];
    this.changes=changes;
    const moved = this.code !== code;
    this.code=code;
    this.state.save=failed ? "failed" : writer || changes.size ? "saved" : "new";
    this.render(moved && !this.copy);
  }
  private persist(next: string, reset=false) {
    this.code=next;
    this.changes=decode(next,this.slot)!;
    try {
      if (this.writer) this.state.save=this.writer(next) ? "saved" : "failed";
      else { localStorage.setItem(key(this.slot),next); this.state.save="saved"; }
    } catch { this.state.save="failed"; }
    this.render(reset);
  }
  private commit(next: string, reset=false) {
    if (next===this.code) { this.render(reset); return; }
    this.before=[...this.before.slice(-63),this.code];
    this.after=[];
    this.persist(next,reset);
  }
  select(value: number) {
    if (materials[value] && !this.copy) this.emit({selected:value,message:""});
  }
  message(text: string) { this.emit({message:text}); }
  home() { this.emit({spawn:this.state.spawn+1,message:""}); }
  reason(id: number, value: number) {
    if (this.copy) return tr("Remix this world to build here");
    if (!Number.isInteger(id) || id<0 || id>=VOLUME || !materials[value]) return tr("Edge of this world");
    if (this.publicSandbox && !this.state.sandbox?.submit) return tr("Waiting for the shared world");
    if (this.publicSandbox ? protectedLanding(id) : protectedCell(id)) return tr("Keep the landing pad clear");
    if (value && overlaps(id,this.player)) return tr("Step out of the way first");
    if (Boolean(this.state.board[id])===Boolean(value)) return tr("Choose an exposed face");
    if (!this.changes.has(id) && this.changes.size>=LIMIT) return tr("World full · restore a block first");
    return "";
  }
  edit(id: number, value: number) {
    const reason=this.reason(id,value);
    if (reason) { this.message(reason); return false; }
    if (this.publicSandbox) return this.state.sandbox?.submit?.({ id, from: this.state.board[id], value }) ?? false;
    const next=new Map(this.changes);
    if (value===this.base[id]) next.delete(id);
    else next.set(id,value);
    this.commit(encode(this.slot,next));
    return true;
  }
  private restore(code: string) {
    const changes = decode(code,this.slot)!;
    const solids = this.materialize(changes);
    this.persist(code, solids.some((value,i) => !!value && !this.state.board[i] && overlaps(i,this.player)));
  }
  undo() {
    if (this.copy || !this.before.length) return;
    this.after.push(this.code);
    this.restore(this.before.pop()!);
  }
  redo() {
    if (this.copy || !this.after.length) return;
    this.before.push(this.code);
    this.restore(this.after.pop()!);
  }
  reset() { if (!this.publicSandbox && !this.copy) this.commit(seedCode(this.slot),true); }
  preview(code: string) {
    if (this.publicSandbox || !decode(code,this.slot)) return false;
    this.arrived = false;
    this.landing = undefined;
    this.copy=code; this.render(true); return true;
  }
  mine() { if (this.publicSandbox) return; this.copy=undefined; this.render(true); }
  remix() {
    if (!this.copy) return;
    const code=this.copy;
    this.copy=undefined;
    this.commit(code,true);
  }
}
