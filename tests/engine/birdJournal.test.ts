import assert from "node:assert/strict";
import { test } from "node:test";
import {
  birdIds, birdRelease, isBirdVerse, readBirdJournal, readBirdSave,
} from "../../src/features/game-portals/birdJournal";

const entry = { id: "birdverse", source: "bird-verse/birdverse", releaseId: birdRelease };
const multilingual = { ...entry, releaseId: "5d5586e02666ce8dfeec42dccf7c251f7cd29fa8b2d843f8f978f6d2d8ff19b7" };
const altai = { ...entry, releaseId: "096baa7507c438542d01869a44d5f0ef5a8f105272e38b3727ff51fe80471552" };
const key = "ekza.portal.v1:" + birdRelease;
const multilingualKey = "ekza.portal.v1:" + multilingual.releaseId;
const altaiKey = "ekza.portal.v1:" + altai.releaseId;
const oldKey = "ekza.portal.v1:d459df14fa8c37d1fc60d193cd60227d0893d4a36f3cfe17fb7b9d2698397851";
const [eagle, raven, magpie] = birdIds;
const prefix = "data:image/jpeg;base64,";
// Exercise image envelope checks without a canvas or a browser decoder.
const photo = prefix + btoa("\xff\xd8\xff\xc0\x00\x0b\x08\x00\xc0\x01\x20\x01\x01\x11\x00\xff\xd9");
const row = { photo, at: 1_798_900_000_000 };
const base = { version: 1, species: eagle, started: true, life: { stage: "chick", practice: 2 } };

test("only reviewed BirdVerse releases can read earlier slots", () => {
  let accesses = 0;
  const read = () => { accesses++; return null; };
  assert.ok(isBirdVerse(entry));
  assert.ok(isBirdVerse(multilingual));
  assert.ok(isBirdVerse(altai));
  assert.equal(isBirdVerse({ ...entry, releaseId: oldKey.split(":")[1] }), false);
  for (const game of [entry, multilingual, altai]) for (const patch of [
    { source: "another/birdverse" }, { id: "birds" }, { releaseId: "a".repeat(64) },
    { app: { schemaVersion: 1 as const, units: 1, steps: 1 } },
  ]) {
    const other = { ...game, ...patch };
    assert.deepEqual(readBirdJournal(other, read), {});
    assert.equal(readBirdSave(other, read), null);
  }
  assert.equal(accesses, 0);
});

test("0.4, 0.5.0 and 0.5.1 can each import the two original 0.3 species and known story fields", () => {
  const calls: string[] = [];
  const legacy = JSON.stringify({
    ...base, unexpected: true,
    life: { ...base.life, injected: true, x: "zero", assist: [true] },
    journal: { [eagle]: { ...row, label: "not trusted" }, [raven]: row, [magpie]: row },
  });
  const read = (slot: string) => { calls.push(slot); return slot === oldKey ? legacy : null; };
  const expected = { [eagle]: row, [raven]: row };
  assert.deepEqual(readBirdSave(entry, read), { ...base, journal: expected });
  assert.deepEqual(calls, [key, multilingualKey, altaiKey, oldKey]);
  calls.length = 0;
  assert.deepEqual(readBirdSave(multilingual, read), { ...base, journal: expected });
  assert.deepEqual(calls, [multilingualKey, altaiKey, oldKey]);
  calls.length = 0;
  assert.deepEqual(readBirdSave(altai, read), { ...base, journal: expected });
  assert.deepEqual(calls, [altaiKey, oldKey]);
  assert.deepEqual(readBirdJournal(entry, read), expected);
});

test("0.5 imports the four reviewed 0.4 photos and leaves other fields behind", () => {
  const calls: string[] = [];
  const journal = Object.fromEntries(birdIds.map(id => [id, row]));
  const saved = { ...base, language: "old", life: { ...base.life, extra: true },
    journal: { ...journal, other: row, [magpie]: { ...row, label: "ignored" } } };
  const read = (slot: string) => {
    calls.push(slot);
    return slot === altaiKey ? JSON.stringify(saved) : null;
  };
  assert.deepEqual(readBirdSave(entry, read), { ...base, journal });
  assert.deepEqual(calls, [key, multilingualKey, altaiKey]);
  calls.length = 0;
  assert.deepEqual(readBirdSave(multilingual, read), { ...base, journal });
  assert.deepEqual(calls, [multilingualKey, altaiKey]);
  calls.length = 0;
  assert.deepEqual(readBirdSave(altai, read), saved);
  assert.deepEqual(calls, [altaiKey]);
  assert.deepEqual(readBirdJournal(entry, read), journal);
});

test("0.5.1 prefers the 0.5.0 story and four photos over older progress", () => {
  const calls: string[] = [];
  const journal = Object.fromEntries(birdIds.map(id => [id, row]));
  const saved = { ...base, journal, language: "old", extra: true };
  const read = (slot: string) => {
    calls.push(slot);
    if (slot === key) return null;
    return JSON.stringify(slot === multilingualKey ? saved : { ...base, journal: {} });
  };
  assert.deepEqual(readBirdSave(entry, read), { ...base, journal });
  assert.deepEqual(calls, [key, multilingualKey]);
  calls.length = 0;
  assert.deepEqual(readBirdSave(multilingual, read), saved);
  assert.deepEqual(calls, [multilingualKey]);
  assert.deepEqual(readBirdJournal(entry, read), journal);
});

test("an invalid 0.5.0 or 0.4 slot does not resurrect older progress", () => {
  const earlier = JSON.stringify({ ...base, journal: { [raven]: row } });
  for (const malformed of ["{", "", JSON.stringify({ ...base, version: 2 }), "鸟".repeat(22000)]) {
    const read = (slot: string) => slot === key || slot === multilingualKey ? null : slot === altaiKey ? malformed : earlier;
    assert.equal(readBirdSave(entry, read), null);
    assert.equal(readBirdSave(entry, slot => slot === multilingualKey ? malformed : read(slot)), null);
  }
});

test("imported pictures share the simulator's 63,000-character budget", () => {
  const jpeg = atob(photo.slice(prefix.length));
  const large = { ...row, photo: prefix + btoa(jpeg.slice(0, -2) + "x".repeat(11900) + jpeg.slice(-2)) };
  const journal = Object.fromEntries(birdIds.map(id => [id, large]));
  const raw = JSON.stringify({ ...base, journal });
  assert.ok(raw.length < 65_536 && 4 * large.photo.length > 63_000);
  const read = (slot: string) => slot === altaiKey ? raw : null;
  const expected = { [eagle]: large, [raven]: large, [magpie]: large };
  assert.deepEqual(readBirdSave(entry, read), { ...base, journal: expected });
  assert.deepEqual(readBirdJournal(entry, read), expected);
});

test("current progress takes precedence and only four named birds appear in Space", () => {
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
