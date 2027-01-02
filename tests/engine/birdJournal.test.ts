import assert from "node:assert/strict";
import { test } from "node:test";
import { birdBridge } from "../../src/features/game-portals/birdBridge";
import {
  birdIds, birdLaunchData, birdRelease, expeditionBirds, hasBirdTrails, hasBirdWorkshop, isBirdVerse, readBirdJournal, readBirdSave,
} from "../../src/features/game-portals/birdJournal";

const entry = { id: "birdverse", source: "bird-verse/birdverse", releaseId: birdRelease };
const trails = { ...entry, releaseId: "da73980c131f2c357f7a4b96cd742dce268c31f2614c22bd07eb5446fac44d10" };
const river = { ...entry, releaseId: "4c32ccf962e68738223b2e94ff02ff79c4e1f4575d900d3930d4b487f87eb975" };
const regional = { ...entry, releaseId: "20ba6aa9c7ea3b2599bbd926ce4ee0997dfd2c272c6b85aacd6c6238afa2a79b" };
const multilingual = { ...entry, releaseId: "5d5586e02666ce8dfeec42dccf7c251f7cd29fa8b2d843f8f978f6d2d8ff19b7" };
const altai = { ...entry, releaseId: "096baa7507c438542d01869a44d5f0ef5a8f105272e38b3727ff51fe80471552" };
const slot = (game: typeof entry) => "ekza.portal.v1:" + game.releaseId;
const key = slot(entry);
const earlier = [regional, multilingual, altai];
const games = [entry, trails, river, ...earlier];
const fourIds = ["aquila-chrysaetos", "corvus-corax", "pica-pica", "falco-tinnunculus"];
const oldKey = "ekza.portal.v1:d459df14fa8c37d1fc60d193cd60227d0893d4a36f3cfe17fb7b9d2698397851";
const [eagle, raven, magpie] = birdIds;
const prefix = "data:image/jpeg;base64,";
// Exercise image envelope checks without a canvas or a browser decoder.
const photo = prefix + btoa("\xff\xd8\xff\xc0\x00\x0b\x08\x00\xc0\x01\x20\x01\x01\x11\x00\xff\xd9");
const row = { photo, at: 1_798_900_000_000 };
const fourPhotos = Object.fromEntries(fourIds.map(id => [id, row]));
const base = { version: 1, species: eagle, started: true, life: { stage: "chick", practice: 2 } };

test("only reviewed BirdVerse releases can read earlier slots", () => {
  let accesses = 0;
  const read = () => { accesses++; return null; };
  for (const game of games) assert.ok(isBirdVerse(game));
  assert.equal(isBirdVerse({ ...entry, releaseId: oldKey.split(":")[1] }), false);
  for (const game of games) for (const patch of [
    { source: "another/birdverse" }, { id: "birds" }, { releaseId: "a".repeat(64) },
    { app: { schemaVersion: 1 as const, units: 1, steps: 1 } },
  ]) {
    const other = { ...game, ...patch };
    assert.deepEqual(expeditionBirds(other), []);
    assert.equal(hasBirdTrails(other), false);
    assert.equal(hasBirdWorkshop(other), false);
    assert.equal(birdBridge(other, false, async () => {}), undefined);
    assert.equal(birdLaunchData(other, null, true), null);
    assert.deepEqual(readBirdJournal(other, read), {});
    assert.equal(readBirdSave(other, read), null);
  }
  assert.equal(accesses, 0);
});

test("the library shows eight birds since 0.6 and four in earlier catalog entries", () => {
  for (const game of [trails, river]) assert.deepEqual(expeditionBirds(game), birdIds);
  assert.deepEqual(expeditionBirds(entry), [...fourIds, "grus-grus", "ardea-cinerea", "anas-platyrhynchos", "hirundo-rustica"]);
  for (const game of earlier) assert.deepEqual(expeditionBirds(game), fourIds);
});

test("only approved trail builds get a one-time launch hint", () => {
  const hint = { birdverseLaunch: "trail" };
  assert.ok(hasBirdTrails(entry));
  assert.ok(hasBirdTrails(trails));
  assert.deepEqual(birdLaunchData(trails, null, true), hint);
  for (const data of [null, [], 1, { version: 2 }]) {
    assert.deepEqual(birdLaunchData(entry, data, true), hint);
  }
  for (const game of [river, ...earlier]) {
    assert.equal(hasBirdTrails(game), false);
    assert.equal(birdLaunchData(game, base, true), base);
  }
  const checkpoint = { ...base, trail: { habitat: "river", river: 23, ridge: 0 } };
  const launch = birdLaunchData(entry, checkpoint, true);
  assert.deepEqual(launch, { ...checkpoint, ...hint });
  assert.equal("birdverseLaunch" in checkpoint, false);
  assert.deepEqual(birdLaunchData(entry, launch), checkpoint);
  assert.equal(birdLaunchData(entry, null), null);
});

test("0.8 opens all eight photos from 0.6 without taking a launch mode from storage", () => {
  const journal = Object.fromEntries(birdIds.map(id => [id, row]));
  const stored = JSON.stringify({ ...base, journal, birdverseLaunch: "trail" });
  const read = (key: string) => key === slot(river) ? stored : null;
  const saved = readBirdSave(entry, read);
  assert.deepEqual(saved, { ...base, journal });
  assert.deepEqual(readBirdJournal(entry, read), journal);
  assert.deepEqual(birdLaunchData(entry, saved, true), { ...base, journal, birdverseLaunch: "trail" });
});

test("each build imports the two original 0.3 species and skips newer slots", () => {
  const legacy = JSON.stringify({
    ...base, unexpected: true,
    life: { ...base.life, injected: true, x: "zero", assist: [true] },
    journal: { [eagle]: { ...row, label: "not trusted" }, [raven]: row, [magpie]: row },
  });
  const expected = { [eagle]: row, [raven]: row };
  for (const [index, game] of games.entries()) {
    const calls: string[] = [];
    const read = (key: string) => { calls.push(key); return key === oldKey ? legacy : null; };
    assert.deepEqual(readBirdSave(game, read), { ...base, journal: expected });
    assert.deepEqual(calls, [...games.slice(index).map(slot), oldKey]);
    assert.deepEqual(readBirdJournal(game, read), expected);
  }
});

test("0.8 imports only four original photos from 0.5.1, 0.5.0 or 0.4 in order", () => {
  const saved = { ...base, language: "old", life: { ...base.life, extra: true },
    journal: { ...fourPhotos, other: row, "grus-grus": row, [magpie]: { ...row, label: "ignored" } } };
  for (const [index, source] of earlier.entries()) {
    const calls: string[] = [];
    const read = (key: string) => {
      calls.push(key);
      if (key === slot(source)) return JSON.stringify(saved);
      return earlier.slice(index + 1).some(game => key === slot(game))
        ? JSON.stringify({ ...base, journal: {} }) : null;
    };
    assert.deepEqual(readBirdSave(entry, read), { ...base, journal: fourPhotos });
    assert.deepEqual(calls, games.slice(0, games.indexOf(source) + 1).map(slot));
    calls.length = 0;
    assert.deepEqual(readBirdSave(source, read), saved);
    assert.deepEqual(calls, [slot(source)]);
    assert.deepEqual(readBirdJournal(source, read), fourPhotos);
    assert.deepEqual(readBirdJournal(entry, read), fourPhotos);
  }
});

test("an invalid earlier slot does not resurrect older progress", () => {
  const legacy = JSON.stringify({ ...base, journal: { [raven]: row } });
  for (const source of [trails, river, ...earlier]) {
    for (const malformed of ["{", "", JSON.stringify({ ...base, version: 2 }), "鸟".repeat(22000)]) {
      const read = (key: string) => key === slot(source) ? malformed : key === oldKey ? legacy : null;
      assert.equal(readBirdSave(entry, read), null);
    }
  }
});

test("imported pictures share the simulator's 63,000-character budget", () => {
  const jpeg = atob(photo.slice(prefix.length));
  const large = { ...row, photo: prefix + btoa(jpeg.slice(0, -2) + "x".repeat(11900) + jpeg.slice(-2)) };
  const journal = Object.fromEntries(fourIds.map(id => [id, large]));
  const raw = JSON.stringify({ ...base, journal });
  assert.ok(raw.length < 65_536 && 4 * large.photo.length > 63_000);
  const read = (key: string) => key === slot(regional) ? raw : null;
  const expected = { [eagle]: large, [raven]: large, [magpie]: large };
  assert.deepEqual(readBirdSave(entry, read), { ...base, journal: expected });
  assert.deepEqual(readBirdJournal(entry, read), expected);
});

test("eight pictures can fill the library within the 64 KiB bridge limit", () => {
  const jpeg = atob(photo.slice(prefix.length));
  const large = { ...row, photo: prefix + btoa(jpeg.slice(0, -2) + "x".repeat(5850) + jpeg.slice(-2)) };
  const journal = Object.fromEntries(birdIds.map(id => [id, large]));
  const raw = JSON.stringify({ ...base, journal });
  assert.ok(raw.length < 65_536 && 8 * large.photo.length <= 63_000);
  assert.deepEqual(readBirdJournal(entry, () => raw), journal);
});

test("current progress takes precedence and only eight named birds appear in Space", () => {
  const journal = Object.fromEntries(birdIds.map(id => [id, row]));
  const saved = { ...base, started: false, journal: { ...journal, other: row } };
  const read = (slot: string) => slot === key ? JSON.stringify(saved) : null;
  assert.deepEqual(readBirdSave(entry, read), saved);
  assert.deepEqual(readBirdJournal(entry, read), journal);
  assert.deepEqual(readBirdJournal(entry, slot => slot === key ? JSON.stringify({ ...base, journal: {} })
    : JSON.stringify(saved)), {});
});

test("missing, oversized or malformed data and remote images never populate the gallery", () => {
  assert.deepEqual(readBirdJournal(entry, () => { throw new Error("disabled"); }), {});
  for (const data of [null, "{", JSON.stringify({ ...base, journal: { [eagle]: row }, version: 2 }),
    JSON.stringify({ ...base, species: raven, journal: { [eagle]: row } }),
    JSON.stringify({ ...base, journal: { [eagle]: row }, x: "鸟".repeat(22000) })])
    assert.deepEqual(readBirdJournal(entry, () => data), {});
  for (const patch of [
    { photo: "https://example.org/a.jpg" }, { photo: "data:image/svg+xml,<svg/>" },
    { photo: prefix + btoa("non-image") }, { photo: photo + '" onclick="' },
    { photo: prefix + btoa(atob(photo.slice(prefix.length)).replace("\x01\x20", "\xff\xff")) },
    { photo: prefix + "A".repeat(24000) }, { at: 0 }, { at: 8e15 }, { at: 1.5 },
  ]) {
    const saved = { ...base, journal: { [eagle]: row, [raven]: { ...row, ...patch } } };
    assert.deepEqual(readBirdJournal(entry, () => JSON.stringify(saved)), { [eagle]: row });
  }
});

test("0.8 keeps the 0.7 walk, story and photographs, dropping extra fields and stale launch hints", () => {
  const trail = { habitat: "river", river: 22.75, ridge: 60 };
  const journal = Object.fromEntries(birdIds.map(id => [id, row]));
  const raw = JSON.stringify({ ...base, journal, birdverseLaunch: "trail",
    trail: { ...trail, walking: true, source: "https://example.org/" } });
  assert.deepEqual(readBirdSave(entry, k => k === slot(trails) ? raw : null), { ...base, journal, trail });
  assert.deepEqual(readBirdSave(entry, k => k === slot(river) ? raw : null), { ...base, journal });
  const bad = JSON.stringify({ ...base, trail: { habitat: "lake", ridge: -2, river: 61 } });
  assert.deepEqual(readBirdSave(entry, k => k === slot(trails) ? bad : null),
    { ...base, journal: {}, trail: { habitat: "ridge", ridge: 0, river: 60 } });
});

test("only approved BirdVerse 0.8 can request the walking stream, and never in a Kids portal", () => {
  assert.ok(hasBirdWorkshop(entry));
  assert.equal(birdBridge(entry, true, async () => {}), undefined);
  for (const previous of games.slice(1)) {
    assert.equal(hasBirdWorkshop(previous), false);
    assert.equal(birdBridge(previous, false, async () => {}), undefined);
  }
  let requests = 0;
  let sent = 0;
  let active!: AbortSignal;
  let emit!: (payload: object) => void;
  const attach = birdBridge(entry, false, async (send, signal) => {
    requests++;
    active = signal;
    emit = send;
  });
  assert.ok(attach);
  const event = { type: "birdverse:trails" };
  const bridge = attach(() => { sent++; });
  for (const invalid of [null, [], 42, event.type, { type: "other" }, { ...event, url: "https://example.org" }])
    bridge.receive(invalid);
  assert.equal(requests, 0);
  bridge.receive(event);
  bridge.receive(event);
  assert.equal(requests, 1);
  assert.equal(active.aborted, false);
  emit({ type: "model" });
  assert.equal(sent, 1);
  bridge.close();
  assert.equal(active.aborted, true);
  emit({ type: "late" });
  assert.equal(sent, 1);
  const cancelled = attach(() => { sent++; });
  cancelled.close();
  cancelled.receive(event);
  assert.equal(requests, 1);
});
