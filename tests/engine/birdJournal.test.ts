import assert from "node:assert/strict";
import { test } from "node:test";
import {
  birdIds, birdRelease, isBirdVerse, readBirdJournal, readBirdSave,
} from "../../src/features/game-portals/birdJournal";

const entry = { id: "birdverse", source: "bird-verse/birdverse", releaseId: birdRelease };
const key = "ekza.portal.v1:" + birdRelease;
const oldKey = "ekza.portal.v1:d459df14fa8c37d1fc60d193cd60227d0893d4a36f3cfe17fb7b9d2698397851";
const [eagle, raven, magpie] = birdIds;
const prefix = "data:image/jpeg;base64,";
// Exercise image envelope checks without a canvas or a browser decoder.
const photo = prefix + btoa("\xff\xd8\xff\xc0\x00\x0b\x08\x00\xc0\x01\x20\x01\x01\x11\x00\xff\xd9");
const row = { photo, at: 1_798_900_000_000 };
const base = { version: 1, species: eagle, started: true, life: { stage: "chick", practice: 2 } };

test("only the approved game and exact update can read the prior BirdVerse slot", () => {
  let accesses = 0;
  const read = () => { accesses++; return null; };
  assert.ok(isBirdVerse(entry));
  for (const patch of [
    { source: "another/birdverse" }, { id: "birds" }, { releaseId: "a".repeat(64) },
    { app: { schemaVersion: 1 as const, units: 1, steps: 1 } },
  ]) {
    const other = { ...entry, ...patch };
    assert.deepEqual(readBirdJournal(other, read), {});
    assert.equal(readBirdSave(other, read), null);
  }
  assert.equal(accesses, 0);
});

test("a first launch imports only known story fields and the two earlier species", () => {
  const calls: string[] = [];
  const legacy = JSON.stringify({
    ...base, unexpected: true,
    life: { ...base.life, injected: true, x: "zero", assist: [true] },
    journal: { [eagle]: { ...row, label: "not trusted" }, [raven]: row, [magpie]: row },
  });
  const read = (slot: string) => { calls.push(slot); return slot === oldKey ? legacy : null; };
  const expected = { [eagle]: row, [raven]: row };
  assert.deepEqual(readBirdSave(entry, read), { ...base, journal: expected });
  assert.deepEqual(calls, [key, oldKey]);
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
