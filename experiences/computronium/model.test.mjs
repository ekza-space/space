import test from "node:test";
import assert from "node:assert/strict";
import {createSession, growthChoices, heatOf, initialState, step} from "./model.mjs";

const think={op:"think"}, cool={op:"cool"}, seal={op:"grow",target:"bridge"};
const contact={op:"grow",target:"vein"}, tick={op:"tick"}, release={op:"release"};
const run=(commands,state=initialState())=>commands.reduce(step,state);
const audition=[think,cool,seal,tick,tick];
const trial=[release,...Array(9).fill(tick)];

test("closing grows the missing tile and captures the preceding pair, with an actual adjacent path",()=>{
  const initial=initialState();
  assert.equal(step(initial,seal),initial);
  const unlocked=run([think,cool]);
  assert.equal(growthChoices(unlocked).find(c=>c.id==="bridge").enabled,true);
  const closed=step(unlocked,seal);
  assert.deepEqual(closed.memory,[think,cool]);
  assert.equal(unlocked.route.length,0);
  assert.equal(closed.route.length,14);
  closed.route.forEach((p,i)=>{
    const next=closed.route[(i+1)%closed.route.length];
    assert.equal(next.reduce((d,v,k)=>d+Math.abs(v-p[k]),0),1);
  });
  assert.equal(step(closed,cool),closed);
  assert.equal(run(audition).phase,"intervene");
});

test("the same habit survives with a physical cold contact and melts without it",()=>{
  const commands=[think,cool,seal,tick,tick,think,...trial];
  assert.equal(run(commands).phase,"lost");
  const safe=run([contact,...commands]);
  assert.equal(safe.phase,"won");
  assert.ok(heatOf(safe)<12);
  assert.ok(safe.coldAge>1);
});

test("production matters as well as surviving three autonomous circles",()=>{
  const s=run([cool,cool,seal,tick,tick,cool,...trial]);
  assert.equal(s.phase,"quiet");
  assert.equal(s.thoughts,0);
});

test("an automatic growth command continues from the latest tip up to the plate edge",()=>{
  const grow={op:"grow",target:"bloom"};
  const before=run([grow,cool,seal]);
  const after=step(before,tick);
  assert.deepEqual(before.tips.bloom,[2,1,-2]);
  assert.deepEqual(after.tips.bloom,[2,1,-3]);
  const full=run([tick,cool,...trial],after);
  assert.deepEqual(full.tips.bloom,after.tips.bloom);
});

test("restart, restore and rewind replay precisely the last manual decision",()=>{
  let saved;
  const s=createSession({save:data=>{saved=data;}});
  s.pause();
  for(const action of audition)s.act(action);
  const choice=s.getSnapshot();
  for(const action of [cool,...trial])s.act(action);
  assert.equal(s.getSnapshot().phase,"won");
  const restored=createSession({saved:JSON.parse(JSON.stringify(saved))});
  restored.pause();
  assert.deepEqual(restored.getSnapshot(),s.getSnapshot());
  restored.rewind();
  assert.deepEqual(restored.getSnapshot(),choice);
  restored.reset();
  assert.deepEqual(restored.getSnapshot(),initialState());
  restored.dispose();s.dispose();
});

test("invalid or incompatible saves start a clean seed",()=>{
  for(const saved of [{version:2,actions:[think]}, {version:1,actions:[think,seal]}, {version:1,actions:[null]}]){
    const s=createSession({saved});
    assert.deepEqual(s.getSnapshot(),initialState()); s.dispose();
  }
});
