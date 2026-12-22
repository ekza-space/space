import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { builtins, nextLookIndex, savedLooks } from "../../src/features/avatar/wardrobe";
import { parseHubCatalogue } from "../../src/features/avatar/hubCatalogue";

describe("Space wardrobe", () => {
  it("steps through filtered results from either end and wraps", () => {
    assert.equal(nextLookIndex(0, -1, 1), -1);
    assert.equal(nextLookIndex(12, -1, 1), 0);
    assert.equal(nextLookIndex(12, -1, -1), 11);
    assert.equal(nextLookIndex(12, 0, -1), 11);
    assert.equal(nextLookIndex(12, 11, 1), 0);
    assert.equal(nextLookIndex(12, 10, -1), 9);
  });

  it("shuffle always changes the preview when possible", () => {
    assert.equal(nextLookIndex(0, -1, "shuffle"), -1);
    assert.equal(nextLookIndex(1, 0, "shuffle"), 0);
    for (let index = -1; index < 458; index++) {
      const next = nextLookIndex(458, index, "shuffle");
      assert.ok(next >= 0 && next < 458 && next !== index);
    }
  });

  it("only resolves favorites from the known collections and keeps local models available offline", () => {
    const hub = parseHubCatalogue({ version: 1, items: [{
      available: true, format: "VRM", license: "CC0", bytes: 32768,
      modelCid: "Qm" + "a".repeat(44), previewCid: "Qm" + "b".repeat(44), modelSha256: "a".repeat(64),
      name: builtins[0].name, collection_name: "100Avatars R1", author: "Polygonal-Mind",
    }] });
    const keys = [builtins[0].reference, "https://example.org/a.vrm", hub[0].reference, "blob:invalid"];
    assert.deepEqual(savedLooks(keys, hub), [builtins[0], hub[0]]);
    assert.deepEqual(savedLooks(keys, []), [builtins[0]]);
  });
});
