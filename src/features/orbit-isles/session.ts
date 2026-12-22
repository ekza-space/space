import { type DraftFormat } from "../sky-trail/cloud";
import {
  decode, encode, materials, overlaps, protectedCell, seedCode,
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

export function parseWorld(hash: string) {
  const match = /^#world=([123])(?:\.(.+))?$/.exec(hash);
  if (!match) return null;
  const slot = Number(match[1]), link = match[2] || "";
  return { slot, link };
}
export function worldPath(slot: number, link = "") {
  return "#world=" + slot + (link ? "." + link : "");
}

type View = {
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
  get draft() { return this.code; }
  get canSwitch() { return true; }
  set paused(value: boolean) { if (this.state.paused !== value) this.emit({paused:value}); }

  constructor(readonly slot: number) {
    if (!validSlot(slot)) throw Error("Unknown world");
    this.room=String(slot);
    this.base = terrain(slot);
    const loaded = worldFormat.load(this.room);
    this.code=loaded.board;
    this.changes=decode(this.code,slot)!;
    this.state={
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
  switchDraft(code: string, writer?: (code:string)=>boolean, failed=false) {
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
    if (this.copy) return "Remix this world to build here";
    if (!Number.isInteger(id) || id<0 || id>=VOLUME || !materials[value]) return "Edge of this world";
    if (protectedCell(id)) return "Keep the landing pad clear";
    if (value && overlaps(id,this.player)) return "Step out of the way first";
    if (Boolean(this.state.board[id])===Boolean(value)) return "Choose an exposed face";
    if (!this.changes.has(id) && this.changes.size>=LIMIT) return "World full · restore a block first";
    return "";
  }
  edit(id: number, value: number) {
    const reason=this.reason(id,value);
    if (reason) { this.message(reason); return false; }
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
  reset() { if (!this.copy) this.commit(seedCode(this.slot),true); }
  preview(code: string) {
    if (!decode(code,this.slot)) return false;
    this.copy=code; this.render(true); return true;
  }
  mine() { this.copy=undefined; this.render(true); }
  remix() {
    if (!this.copy) return;
    const code=this.copy;
    this.copy=undefined;
    this.commit(code,true);
  }
}
