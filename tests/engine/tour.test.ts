import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedHost, entryIntent, productionHost, returnSwipe } from "../../src/features/tour/embed";
import {
  ids,
  words,
  extra,
  spaceLink,
  signup,
  directory,
  githubMap,
  githubStop,
  isExhibit,
  resourceTarget,
} from "../../src/features/tour/content";

describe("solo tour", () => {
  it("only requests known Space entries without forwarding URLs or credentials", () => {
    for (const lang of ["en", "ru", "zh"] as const) {
      const hall = spaceLink(lang);
      assert.deepEqual(entryIntent(lang, hall), { type: "ekza:enter-space", world: "hall" });
      assert.deepEqual(entryIntent(lang, hall + "#omoba"), { type: "ekza:enter-space", world: "omoba" });
      for (const other of [hall + "#kids", hall + "&token=private", signup(lang), githubMap]) {
        assert.equal(entryIntent(lang, other), undefined);
      }
    }
  });
  it("only returns for a deliberate downward swipe", () => {
    assert.ok(returnSwipe(12, 100));
    for (const [dx, dy] of [[0, 60], [0, -120], [-90, 115], [80, 5]])
      assert.equal(returnSwipe(dx, dy), false);
  });
  it("only sends production messages to the Ekza homepage", () => {
    for (const url of ["https://ekza.io", "https://www.ekza.io"]) {
      assert.equal(productionHost(url), true);
      assert.equal(allowedHost(url + "/?lang=ru", "space.ekza.io", false), url);
    }
    for (const url of [
      "",
      "http://ekza.io",
      "https://ekza.io.invalid",
      "https://www.ekza.io.invalid",
      "https://www.ekza.io:3443",
      "https://ekza.io@wrong.invalid/",
      "http://localhost:3416",
      "https://space.ekza.io",
      "https://ekza.io:3443",
    ]) {
      assert.equal(productionHost(url), false);
      assert.equal(allowedHost(url, "space.ekza.io", false), undefined);
    }
  });
  it("only enables local integration between two development loopback origins", () => {
    const parent = "http://127.0.0.1:3416";
    assert.equal(allowedHost(parent, "localhost", true), parent);
    assert.equal(allowedHost(parent, "localhost", false), undefined);
    assert.equal(allowedHost(parent, "space.ekza.io", true), undefined);
    assert.equal(allowedHost("http://test.invalid", "127.0.0.1", true), undefined);
  });
  it("opens only GitHub resources in isolated tabs and keeps Space as the final gate", () => {
    assert.equal(githubMap, "https://github.com/ekza-space#system-map");
    assert.equal(ids[ids.length - 1], "space");
    assert.deepEqual(
      ids.filter((_, i) => !isExhibit(i)),
      ["welcome", "github", "space"]
    );
    for (const lang of ["en", "ru", "zh"] as const) {
      assert.equal(extra(lang)[githubStop - 1], githubMap);
      assert.ok(directory(lang).includes(githubMap));
      assert.equal(words[lang].nav[githubStop], "GitHub");
      assert.deepEqual(resourceTarget(githubMap), { target: "_blank", rel: "noopener noreferrer" });
      assert.equal(resourceTarget(spaceLink(lang)).target, "_top");
      assert.equal(resourceTarget(signup(lang)).target, "_top");
    }
  });
  it("keeps every station translated with a valid destination and optional signup", () => {
    for (const lang of ["en", "ru", "zh"] as const) {
      const t = words[lang];
      assert.equal(ids.length, 9);
      assert.equal(extra(lang)[ids.indexOf("omoba") - 1], spaceLink(lang) + "#omoba");
      assert.ok(t.walk && t.read && t.classic);
      assert.equal(t.steps.length, ids.length);
      assert.equal(t.nav.length, ids.length);
      for (const row of t.steps) {
        assert.equal(row.length, 4);
        assert.ok(row.every(Boolean));
      }
      assert.equal(directory(lang).length, t.links.length);
      assert.equal(extra(lang).length, t.resources.length);
      assert.equal(extra(lang)[ids.length - 2], signup(lang));
      assert.equal(spaceLink(lang), "https://space.ekza.io/space/1?lang=" + lang);
      for (const target of [...directory(lang), ...extra(lang)])
        assert.equal(new URL(target).protocol, "https:");
    }
  });
});
