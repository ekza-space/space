import test from "node:test";
import assert from "node:assert/strict";
import { createKit, progressStore, stars } from "../kit.mjs";
import { catalog } from "../catalog.mjs";
import { courses } from "../modules/islands/courses.mjs";

test("the library contains only reviewed children's games and piano", () => {
  assert.deepEqual(catalog.map(c => c.id).sort(), ["piano", ...courses.keys()].sort());
  assert.ok(catalog.every(course => course.name.length === 3 && course.name.every(Boolean)));
});

test("lifecycle isolates progress and ignores late saves and exits from closed lessons", () => {
  let api, closed = 0, exited = 0, removed = 0;
  const root = { replaceChildren() { removed++; } };
  const host = { lang: "ru", exit: () => { exited++; } };
  const mount = (_, ctx) => { api = ctx; return () => { closed++; }; };
  const store = progressStore(null);
  const kit = createKit([{id:"a",mount}, {id:"b",mount}], store);
  kit.open(root, "a", host);
  const old = api;
  api.save({stars: 2});
  kit.open(root, "b", host);
  assert.equal(api.progress, null);
  old.exit();
  old.save({ stars:3 });
  assert.equal(exited, 0);
  assert.equal(store.read("a").stars, 2);
  assert.equal(closed, 1);
  assert.equal(removed, 1);
  kit.open(root, "a", host);
  assert.equal(api.progress.stars, 2);
  api.progress.stars = 99;
  assert.equal(store.read("a").stars, 2);
  kit.close();
  kit.close();
  assert.equal(closed, 3);
  assert.throws(() => kit.open(root, "https://example.org", host));
  assert.throws(() => kit.open(root, "b", { ...host, lang: "unknown" }));
});

test("a missing or blocked storage provider still lets children play", () => {
  const store = progressStore({ getItem() { return "{oops"; }, setItem() { throw new Error("blocked"); } });
  assert.equal(store.read("piano"), null);
  assert.equal(store.write("piano", {stars:1}), false);
  assert.equal(stars(store.read("piano")), 1);
  assert.equal(stars({stars: Infinity}), 0);
  assert.equal(stars({stars: 0.1}), 0);
  assert.equal(store.write("piano", "x".repeat(300000)), false);
  assert.equal(stars(store.read("piano")), 1);
});
