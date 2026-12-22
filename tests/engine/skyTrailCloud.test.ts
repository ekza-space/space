import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { TrailCloud, cachedIsland, liveId, openPublished, type IslandSave } from "../../src/features/sky-trail/cloud";
import { STARTER, draftKey, trailCode, paint, GAP } from "../../src/features/sky-trail/model";
import { TrailSession } from "../../src/features/sky-trail/session";

function fixture(t: TestContext) {
  const entries = new Map<string, string>();
  const player = "player-a";
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (k: string) => entries.get(k), setItem: (k: string, v: string) => entries.set(k, v),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, "localStorage"); });
  let saved: IslandSave | undefined;
  let writes = 0;
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));
  let next: Promise<unknown> | undefined;
  const api = async (op: object) => {
    const req = op as { action: string; room: number; revision: number; code: string; accountId: string };
    if (req.action === "list") return { items: saved && req.accountId === player ? [saved] : [] };
    assert.equal(req.accountId, player);
    if (next) { const gate = next; next = undefined; await gate; }
    if (req.revision !== (saved?.revision ?? 0)) throw { status: 409 };
    writes++;
    saved = { room: req.room, revision: req.revision + 1, code: req.code, shareId: null, publishedCode: null };
    return { item: saved };
  };
  function editor() {
    const session = new TrailSession("1");
    const cloud = new TrailCloud(session, api);
    cloud.connect(player,true);
    t.after(() => cloud.stop());
    return { session, cloud };
  }
  return { entries, editor, player, pause, writes: () => writes, saved: () => saved, waitFor: (p: Promise<unknown>) => { next = p; } };
}

test("guest import is explicit, account and shared drafts never enter guest storage or another account", async t => {
  const f = fixture(t);
  const {session,cloud} = f.editor();
  await f.pause();
  session.begin(GAP); session.end();
  const guest = session.draft;
  assert.equal(f.writes(),0);
  cloud.choose("device"); await f.pause();
  assert.equal(f.saved()?.code, trailCode(guest));
  session.begin(0); session.end();
  await cloud.flush();
  assert.equal(f.entries.get(draftKey("1")),trailCode(guest));
  const privateCode = trailCode(session.draft);
  assert.notEqual(privateCode,trailCode(guest));
  session.preview(trailCode(STARTER));
  await cloud.refresh();
  assert.equal(session.snapshot().board,STARTER);
  assert.equal(f.saved()?.code,privateCode);
  session.mine();
  assert.equal(trailCode(session.draft),privateCode);
  cloud.connect("player-b",true);
  await f.pause();
  assert.equal(session.draft,guest);
  assert.equal(session.snapshot().canUndo,false);
  assert.equal(cloud.remote,undefined);
  cloud.connect(f.player,true);
  await f.pause();
  assert.equal(trailCode(session.draft),privateCode);
});

test("offline changes recover after reload, a stale writer needs a decision before replacing a newer island", async t => {
  const f = fixture(t);
  const a = f.editor(); await f.pause();
  a.cloud.choose("device"); await f.pause();
  const b = f.editor(); await f.pause();
  a.cloud.connect(f.player,false);
  a.session.begin(0); a.session.end();
  assert.equal(a.cloud.snapshot().phase,"offline");
  const local = a.session.draft;
  a.cloud.stop();
  const c = f.editor(); await f.pause();
  await c.cloud.flush();
  assert.equal(f.saved()?.code,trailCode(local));
  b.session.begin(1); b.session.end();
  await b.cloud.flush();
  assert.equal(b.cloud.snapshot().phase,"conflict");
  assert.equal(f.writes(),2);
  const theirs = b.session.draft;
  b.cloud.choose("device"); await f.pause();
  assert.equal(f.saved()?.code,trailCode(theirs));
  await c.cloud.refresh();
  assert.equal(c.session.draft,theirs);
});

test("edits during a write survive the response, and a delayed response cannot switch users", async t => {
  const f = fixture(t);
  const {cloud, session} = f.editor(); await f.pause();
  let release!: () => void;
  f.waitFor(new Promise<void>(done => { release = done; }));
  cloud.choose("device");
  session.begin(0); session.end();
  release(); await f.pause();
  assert.equal(cachedIsland(f.player,"1")?.dirty,true);
  await cloud.flush();
  assert.equal(f.saved()?.code,trailCode(paint(STARTER,0,"path")));
  f.waitFor(new Promise<void>(done => { release = done; }));
  session.begin(1); session.end();
  const writing = cloud.flush();
  cloud.connect("player-b",true);
  release(); await writing;
  assert.equal(session.draft,STARTER);
  assert.equal(cloud.snapshot().linked,false);
  assert.equal(cachedIsland("player-b","1"),undefined);
});

test("only a well-formed live island and a validated grid are accepted",async () => {
  const link = "abcdabcd-1234-4222-8245-ffffccccdddd";
  assert.equal(liveId("https://space.ekza.io/space/1#trail=live-" + link),link);
  assert.equal(liveId("live-" + link + "&foo=1"), null);
  await assert.rejects(openPublished(async () => ({room:1,code:"broken"}),link));
  assert.equal(await openPublished(async () => ({room:1,code:trailCode(STARTER)}),link),trailCode(STARTER));
});
