import { test } from "node:test";
import assert from "node:assert/strict";
import {
  priorCards,
  firstCourse,
  projectLetters,
  updateLetters,
  letterSummary,
} from "../../src/features/kids/letters";

const entry = { id: "letter-isles", source: "ekza-space/letter-isles", releaseId: firstCourse };

test("a one-time Letter Isles import is pinned and constrained to the card schema", () => {
  for (const patch of [{ id: "other" }, { source: "someone/letter-isles" }, { releaseId: "f".repeat(64) }]) {
    assert.equal(
      priorCards({ ...entry, ...patch }, () => assert.fail("unexpected save read")),
      null
    );
  }
  const migrated = priorCards(entry, (id) => {
    assert.equal(id, "07a7b5695f21d73ce5d926dfbf01ccd580eab6cc3cd3e78f4714fad87d266cfe");
    return {
      version: 1,
      lang: "en",
      sound: false,
      ru: { page: 6, book: "ЁЁ!", match: "Ь", listen: "Ъ", other: "data" },
      en: { page: 26, book: "X" },
      arbitrary: "discard",
    };
  });
  assert.deepEqual(migrated, {
    version: 1,
    lang: "en",
    sound: false,
    ru: { page: 6, book: "Ё", match: "Ь", listen: "Ъ" },
    en: { page: 0, book: "X", match: "", listen: "" },
  });
  assert.equal(
    priorCards(entry, () => null),
    null
  );
  assert.equal(
    priorCards(entry, () => ({ version: 1, lang: "constructor" })),
    null
  );
});

test("only completed four-step lessons count and only a valid in-progress letter can be suggested", () => {
  const data = {
    version: 1,
    lang: "ru",
    ru: { path: [4, 4, 2, ...Array(30).fill(0)], resume: 2 },
    en: { path: [4, ...Array(25).fill(0)], resume: 0 },
  };
  assert.deepEqual(projectLetters(data), { alphabet: "ru", ru: 2, en: 1, active: 2 });
  assert.deepEqual(projectLetters({ ...data, lang: "en" }), { alphabet: "en", ru: 2, en: 1, active: null });
  for (const value of [
    null,
    {},
    { version: 1, lang: "en" },
    { ...data, ru: { path: [] } },
    { ...data, en: { path: Array(26).fill(5) } },
    { ...data, lang: "toString" },
  ]) {
    assert.equal(projectLetters(value), undefined);
  }
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    let storage = "{}";
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => storage,
        setItem: (_: string, s: string) => {
          storage = s;
        },
      },
    });
    updateLetters({ ...entry, source: "other/game" }, data);
    assert.equal(letterSummary(), undefined);
    updateLetters(entry, data);
    assert.deepEqual(letterSummary(), { ru: 2, en: 1, resume: "В" });
    storage = '{"alphabet":"ru","active":"hi","ru":1000,"en":0}';
    assert.equal(letterSummary(), undefined);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("disabled");
      },
    });
    assert.doesNotThrow(() => updateLetters(entry, data));
    assert.equal(letterSummary(), undefined);
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
