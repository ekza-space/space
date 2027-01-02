import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { gameRoute } from "../../src/features/game-portals/route";
import { fetchGame, listGames, parseRegistry, registry } from "../../src/features/game-portals/registry";
import { arenaIntent } from "../../src/features/game-portals/arena";
import { invitation } from "../../src/features/portal-hall/servers";
import { worldFor } from "../../src/analytics/first-party/session";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const root = "https://raw.githubusercontent.com/team/starlight/" + "a".repeat(40) + "/published/";
const frame = "<h1>A new game</h1>";

function release(url = "./frame.html") {
  const title = "Starlight", id = "starlight";
  const manifest = JSON.stringify({ protocol: 1, title, id, frame: { url, sha256: sha(frame) } });
  const entry = { id, title, mode: "frame", releaseId: sha(manifest), manifest: root + "manifest.json", listed: true };
  const catalog = { version: 1, entries: [entry], revokedReleaseIds: [] as string[] };
  const files = new Map([[entry.manifest, manifest], [root + "frame.html", frame]]);
  const fetcher: typeof fetch = async (target, options) => {
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.redirect, "error");
    assert.equal(options?.referrerPolicy, "no-referrer");
    const path = String(target);
    if (path === registry) return new Response(JSON.stringify(catalog));
    assert.ok(files.has(path));
    return new Response(files.get(path));
  };
  return { entry, catalog, files, fetcher, signal: new AbortController().signal };
}

test("a data-only approval adds a frame and withdrawal prevents a stale launch", async () => {
  const { entry, catalog, fetcher, signal } = release();
  catalog.entries = [];
  assert.deepEqual(await listGames(signal, fetcher), []);
  await assert.rejects(fetchGame(entry.id, signal, fetcher));
  catalog.entries.push(entry);
  assert.equal((await listGames(signal, fetcher))[0].id, entry.id);
  const loaded = await fetchGame(entry.id, signal, fetcher);
  assert.equal(new TextDecoder().decode(loaded.bytes), frame);
  catalog.revokedReleaseIds.push(entry.releaseId);
  await assert.rejects(fetchGame(entry.id, signal, fetcher));
  catalog.revokedReleaseIds = [];
  entry.listed = false;
  await assert.rejects(fetchGame(entry.id, signal, fetcher));
});

test("community submissions cannot become native code or claim the Nightshift arena", () => {
  const { entry, catalog } = release();
  for (const change of [
    { mode: "scene" }, { id: "nightshift" }, { id: "one/two" }, { title: "Test\u202e" },
    { manifest: root.replace("a".repeat(40), "main") + "manifest.json" },
    { manifest: "/frame/manifest.json" }, { manifest: root + "../manifest.json" },
  ]) assert.throws(() => parseRegistry({ ...catalog, entries: [{ ...entry, ...change }] }));
  assert.throws(() => parseRegistry({ ...catalog, entries: [entry, { ...entry, releaseId: sha("other") }] }));
});

test("both hashes, the display title, game id and artifact location are checked", async () => {
  for (const path of [root + "manifest.json", root + "frame.html"]) {
    const { entry, files, signal, fetcher } = release();
    files.set(path, files.get(path) + " ");
    await assert.rejects(fetchGame(entry.id, signal, fetcher));
  }
  for (const mismatch of [{ id: "other" }, { title: "other" }]) {
    const { entry, signal, fetcher } = release();
    Object.assign(entry, mismatch);
    await assert.rejects(fetchGame(entry.id, signal, fetcher));
  }
  const { entry, signal, fetcher } = release("https://elsewhere.example/frame.html");
  await assert.rejects(fetchGame(entry.id, signal, fetcher), /reviewed release/);
});

test("logical portals coexist with arcade ids and older room links", () => {
  const origin = "https://space.ekza.io";
  assert.deepEqual(gameRoute("#nightshift"), gameRoute("#game/nightshift"));
  assert.deepEqual(gameRoute("#nightshift=east.ABCDEFGHJK23"), { id: "nightshift", invite: "east.ABCDEFGHJK23" });
  assert.equal(worldFor("/space/1", "#game/starlight"), "experience");
  assert.deepEqual(invitation(origin + "/space/1#game/starlight", origin), { kind: "room", room: "1", hash: "#game/starlight" });
  assert.equal(invitation(origin + "/space/2#game/starlight", origin), null);
  for (const hash of ["#game/https://a.com", "#game/", "#game/..", "#game=foo", "#game/a?a=b", "#game/nightshift=x"])
    assert.equal(gameRoute(hash), null);
});

test("the trail link selects only BirdVerse inside Portal Hall", () => {
  const origin = "https://space.ekza.io";
  const hash = "#game/birdverse/trails";
  assert.deepEqual(gameRoute("#game/birdverse"), { id: "birdverse" });
  assert.deepEqual(gameRoute(hash), { id: "birdverse", trails: true });
  assert.equal(worldFor("/space/1", hash), "experience");
  assert.deepEqual(invitation(origin + "/space/1" + hash, origin), { kind: "room", room: "1", hash });
  assert.equal(invitation(origin + "/space/2" + hash, origin), null);
  for (const fragment of ["#game/other/trails", "#game/birdverse/other", hash + "/", hash + "?id=other"])
    assert.equal(gameRoute(fragment), null);
});

test("only bounded, typed game controls cross the arena channel", () => {
  const ok = { seq: 1, yaw: .3, pitch: 0, weapon: 0, aim: false, sprint: true, walk: 1, strafe: 0,
    fire: false, jump: false, toss: false, load: false };
  assert.deepEqual(arenaIntent({ ...ok, address: "example" }), ok);
  for (const patch of [{ seq: 1.5 }, { weapon: 4 }, { pitch: NaN }, { strafe: -2 }, { fire: "true" }])
    assert.equal(arenaIntent({ ...ok, ...patch }), undefined);
});
