import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cell, center, decode, encode, index, LIMIT, protectedCell, rectangles,
  SPAWN, terrain, trace, UNIT, VOLUME,
} from "../../src/features/orbit-isles/model";
import { key, parseWorld, WorldSession, worldFormat } from "../../src/features/orbit-isles/session";
import { cachedIsland, TrailCloud } from "../../src/features/sky-trail/cloud";
import { surface } from "../../src/features/orbit-isles/surface";

test("terrain hides internal faces but retains the underside and perimeter of bridges",()=>{
  const board=new Uint8Array(VOLUME);
  const triangles=()=>{
    const mesh=surface(board);
    const count=mesh.index!.count/3;
    assert.equal(mesh.getAttribute("position").count,mesh.getAttribute("color").count);
    mesh.dispose();
    return count;
  };
  board[index(0,6,0)]=1;
  const one=triangles();
  assert.equal(one,28); // top and bottom, four bevels, two quads per wall
  board[index(1,6,0)]=7;
  assert.equal(triangles(),2*one-8);
  board[index(1,7,0)]=5;
  assert.equal(triangles(),3*one-8-12);
});

test("each starter has a safe landing and precise, non-overlapping solid boxes", () => {
  for (const slot of [1,2,3]) {
    const board=terrain(slot);
    const hit=trace(board,SPAWN,[0,-1,0],3)!;
    assert.equal(hit.id,index(0,3,5));
    assert.equal(protectedCell(hit.id),true);
    const covered=new Uint8Array(VOLUME);
    const boxes=rectangles(board);
    assert.ok(boxes.length<200);
    for(const {id,half} of boxes) {
      const [x,y,z]=cell(id);
      for(let i=0;i<Math.round(2*half[0]/UNIT);i++)
        for(let j=0;j<Math.round(2*half[2]/UNIT);j++) covered[index(x+i,y,z+j)]++;
    }
    assert.deepEqual(covered,board.map(v=>Number(!!v)));
  }
});

test("island visitors arrive apart without changing drafts or teleporting on reconnect", () => {
  for (const slot of [1, 2, 3]) {
    const first = new WorldSession(slot);
    first.arrive([]);
    first.arrive([SPAWN]);
    assert.deepEqual(first.spawnPosition, SPAWN);
    assert.equal(first.snapshot().spawn, 0);

    const second = new WorldSession(slot);
    second.arrive([undefined]); // Another socket joined just before its first move packet.
    assert.deepEqual(second.spawnPosition, [1.5 * UNIT, SPAWN[1], SPAWN[2]]);
    assert.equal(second.snapshot().spawn, 1);
    assert.equal(second.draft, first.draft);
    second.arrive([SPAWN, second.spawnPosition]);
    assert.equal(second.snapshot().spawn, 1);
    second.preview(first.draft);
    second.arrive([SPAWN]);
    assert.deepEqual(second.spawnPosition, SPAWN);
    second.mine();
    second.arrive([SPAWN]);
    assert.notDeepEqual(second.spawnPosition, SPAWN);
  }
  const moving = new WorldSession(3);
  moving.player = [3, 1, 4];
  moving.arrive([SPAWN]);
  assert.equal(moving.snapshot().spawn, 0);
});

test("arrival and fall recovery avoid holes and personal buildings", () => {
  const session = new WorldSession(3);
  session.edit(index(1, 3, 5), 0);
  session.edit(index(-2, 4, 5), 2);
  const draft = session.draft;
  session.arrive([SPAWN]);
  assert.deepEqual(session.spawnPosition, [3 * UNIT, SPAWN[1], SPAWN[2]]);
  assert.equal(session.draft, draft);
  session.edit(index(3, 3, 5), 0);
  assert.deepEqual(session.spawnPosition, SPAWN);
});

test("ray picking selects all six exposed neighbors, respects occluders and bounds",()=>{
  const board=new Uint8Array(VOLUME);
  const id=index(-4,6,0);
  board[id]=5;
  for(const axis of [0,1,2]) for(const sign of [-1,1]){
    const pos=center(...cell(id)), dir:[number,number,number]=[0,0,0];
    dir[axis]=-sign;
    pos[axis]+=3*sign;
    const expected=cell(id);
    expected[axis]+=sign;
    const hit=trace(board,pos,dir,10)!;
    assert.equal(hit.id,id);
    assert.equal(hit.before,index(...expected));
    assert.equal(trace(board,pos,dir,1),null);
    board[hit.before]=1;
    assert.equal(trace(board,pos,dir,10)?.id,hit.before);
    board[hit.before]=0;
  }
  assert.equal(index(-17,3,0),-1);
  assert.equal(index(3,20,0),-1);
});

test("world saves are sorted and bounded, reject malformed words, wrong slots and spawn edits",()=>{
  const entries=new Map([[VOLUME-1,7],[0,0],[3,1]]);
  const code=encode(1,entries);
  assert.deepEqual(decode(code,1),entries);
  assert.equal(decode(code,2),null);
  for(const invalid of ["oi1-1___","oi1-1A","oi1-1AB=","oi1-1AAAAAB","oi1-1"+"AAA".repeat(LIMIT+1),
    encode(1,new Map([[index(0,3,5),0]])),encode(1,new Map([[index(0,5,5),1]]))])
    assert.equal(decode(invalid,1),null);
  assert.equal(parseWorld("#world=4"),null);
  assert.equal(parseWorld("#world=2."+code)?.link,code);
  assert.equal(worldFormat.read(code,2),null);
});

test("placing, mining, history and remixes keep guest slots and account caches separate",async t=>{
  const data=new Map<string,string>();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v),
  }});
  t.after(()=>{Reflect.deleteProperty(globalThis,"localStorage");});
  const session=new WorldSession(1);
  assert.equal(session.edit(index(0,3,5),0),false);
  const id=index(1,4,5);
  session.player=center(...cell(id));
  assert.equal(session.edit(id,2),false);
  session.player=SPAWN;
  assert.equal(session.edit(id,6),true);
  const built=session.draft;
  assert.equal(session.edit(id,0),true);
  assert.equal(session.draft,"oi1-1");
  session.undo(); assert.equal(session.draft,built);
  session.redo(); assert.equal(session.draft,"oi1-1");
  session.undo();
  assert.equal(new WorldSession(1).draft,built);
  assert.equal(new WorldSession(2).draft,"oi1-2");
  assert.equal(session.preview("oi1-1"),true);
  assert.equal(session.edit(id,5),false);
  assert.equal(data.get(key(1)),built);
  session.remix();session.undo();assert.equal(session.draft,built);
  const sync=new TrailCloud(session,async raw=>{
    const op=raw as {action:string;code:string};
    return op.action==="list"?{items:[]}:{item:{room:1,code:op.code,shareId:null,publishedCode:null,revision:1}};
  },worldFormat);
  t.after(()=>sync.stop());
  sync.connect("owner",true);
  await new Promise(r=>setTimeout(r,0));
  sync.choose("device");
  await new Promise(r=>setTimeout(r,0));
  assert.equal(sync.snapshot().phase,"ready");
  assert.equal(cachedIsland("owner","1",worldFormat)?.code,built);
  assert.equal(cachedIsland("owner","1"),undefined);
  sync.connect("owner",false);
  session.edit(id,0);
  assert.equal(sync.snapshot().phase,"offline");
  assert.equal(data.get(key(1)),built);
  sync.connect(undefined,false);
  assert.equal(session.draft,built);
});
