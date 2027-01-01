import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedHost } from "../../src/features/tour/embed";
import { ids, words, extra, spaceLink, signup, directory } from "../../src/features/tour/content";

describe("solo tour", () => {
  it("only sends production messages to the Ekza homepage", () => {
    for (const url of ["https://ekza.io", "https://www.ekza.io"]) {
      assert.equal(allowedHost(url + "/?lang=ru", "space.ekza.io", false), url);
    }
    for (const url of [
      "",
      "http://ekza.io",
      "https://ekza.io.invalid",
      "https://ekza.io@wrong.invalid/",
      "http://localhost:3416",
      "https://space.ekza.io",
      "https://ekza.io:3443",
    ]) {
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
  it("keeps every station translated with a valid destination and optional signup", () => {
    for (const lang of ["en", "ru", "zh"] as const) {
      const t = words[lang];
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
