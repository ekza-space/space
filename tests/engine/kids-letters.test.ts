import { test } from "node:test";
import assert from "node:assert/strict";
import { courses, legacyGuest, acceptsCourse, doorFor } from "../../src/features/kids/courses";
import { letterSummary } from "../../src/features/kids/letters";
import { courseKey, loadLocal } from "../../src/features/game-portals/learning";
import { parseRegistry, fetchGame } from "../../src/features/game-portals/registry";

const old = "ekza.portal.v1:07a7b5695f21d73ce5d926dfbf01ccd580eab6cc3cd3e78f4714fad87d266cfe";
const first = "ekza.portal.v1:3993aaf43eb6ed12f209126628ee8768d8f7ba51edad06edb0e650a7c2ca032e";
const legacy = {
  version: 1,
  lang: "ru",
  sound: false,
  ru: { path: [4, 4, 2, ...Array(30).fill(0)], resume: 2, book: "ЁЁ!", page: 2 },
  en: { path: [4, ...Array(25).fill(0)], resume: 0, match: "BB" },
  extra: "discard",
};

test("import only the approved alphabet releases and sanitize cards, paths and counters", () => {
  const read = (key: string) => (key === first ? legacy : assert.fail("unexpected save read " + key));
  const migrated = legacyGuest(courses.letters, read);
  assert.deepEqual(letterSummary(migrated), { ru: 2, en: 1, resume: "В" });
  assert.deepEqual(letterSummary({ ...legacy, lang: "en" }), { ru: 2, en: 1, resume: "" });
  assert.equal((migrated as typeof legacy).extra, undefined);
  assert.equal((migrated as typeof legacy).ru.book, "Ё");
  assert.equal((migrated as typeof legacy).sound, false);
  const cards = legacyGuest(courses.letters, (key) => (key === old ? { ...legacy, lang: "en" } : null));
  assert.deepEqual(letterSummary(cards), { ru: 0, en: 0, resume: "" });
  assert.equal((cards as typeof legacy).en.match, "B");
  assert.equal(
    legacyGuest(courses.letters, () => ({ version: 1, lang: "constructor" })),
    null
  );
  for (const bad of [
    null,
    {},
    { ...legacy, ru: { path: [] } },
    { ...legacy, en: { path: Array(26).fill(5) } },
    { ...legacy, lang: "constructor" },
  ])
    assert.equal(letterSummary(bad), undefined);
});

test("opening the new build on an older Space cannot mask learned letters or reset medals", () => {
  const read = (key: string) => (key === first ? legacy : { memory: 14, patterns: 27 });
  const empty = { version: 1, lang: "en", ru: { path: Array(33).fill(0) }, en: { path: Array(26).fill(0) } };
  assert.deepEqual(letterSummary(legacyGuest(courses.letters, read, empty)), { ru: 2, en: 1, resume: "В" });
  const recent = { ...empty, en: { path: [0, 4, ...Array(24).fill(0)], match: "C" } };
  const merged = legacyGuest(courses.letters, read, recent);
  assert.deepEqual(letterSummary(merged), { ru: 2, en: 2, resume: "" });
  assert.equal((merged as typeof legacy).en.match, "BC");
  assert.deepEqual(legacyGuest(courses.patterns, read, { game: "patterns", rounds: 1, board: { seed: 4 } }), {
    version: 1,
    game: "patterns",
    rounds: 27,
    board: { seed: 4 },
  });
});

test("two games in one repository own independent checkpoints. Profiles never implicitly inherit guest data", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([
    [first, JSON.stringify(legacy)],
    ["ekza.kids.rounds.v1", '{"memory":12,"math":2,"patterns":23,"private":"no"}'],
  ]);
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key: string) => values.get(key) },
    });
    assert.deepEqual(loadLocal(courses.memory).value, { rounds: 12 });
    assert.deepEqual(loadLocal(courses.patterns).value, { rounds: 23 });
    assert.deepEqual(letterSummary(loadLocal(courses.letters).value), { ru: 2, en: 1, resume: "В" });
    assert.notEqual(courseKey(courses.patterns), courseKey(courses.memory));
    for (const course of Object.values(courses)) {
      assert.equal(loadLocal(course, "other").value, null);
      assert.equal(loadLocal({ ...course, source: "other/game" }).value, null);
      assert.equal(
        legacyGuest({ ...course, source: "other/game" }, () => assert.fail("wrong source")),
        null
      );
      assert.equal(loadLocal(course).pending.length, 0);
    }
    assert.equal(values.size, 2);
    values.set("ekza.kids.rounds.v1", '{"patterns":1001,"memory":"9"}');
    assert.deepEqual(loadLocal(courses.patterns).value, { rounds: 999 });
    assert.equal(loadLocal(courses.memory).value, null);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    assert.equal(loadLocal(courses.memory).value, null);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("each physical gate requires its own approved publisher, grant and schema", async () => {
  for (const [door, course] of Object.entries(courses)) {
    assert.equal(doorFor(course.id), door);
    assert.equal(acceptsCourse({ ...course, source: "unrelated/author" }), false);
    const entry = {
      id: course.id,
      title: "course",
      mode: "frame",
      listed: true,
      releaseId: "a".repeat(64),
      manifest:
        "https://raw.githubusercontent.com/" + course.source + "/" + "b".repeat(40) + "/manifest.json",
    };
    const app = {
      ...course.app,
      placements: ["kids"],
      permissions: ["save.self", "progress.self", "practice.append"],
    };
    const catalog = { version: 1, entries: [{ ...entry, app }] };
    assert.deepEqual(parseRegistry(catalog)[0].app, course.app);
    assert.throws(() => parseRegistry({ ...catalog, entries: [{ ...entry, app: { ...app, steps: 9 } }] }));
    let calls = 0;
    await assert.rejects(
      fetchGame(
        entry.id,
        new AbortController().signal,
        async () => {
          calls++;
          return new Response(JSON.stringify({ ...catalog, entries: [entry] }));
        },
        true
      )
    );
    assert.equal(calls, 1, "do not download a non-Kids game");
  }
});
