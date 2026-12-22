import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HUB_GATEWAY, hubChoice, hubReference, checkHubModel, filterHubAvatars, isHubReference, parseHubCatalogue,
} from "../../src/features/avatar/hubCatalogue";

const base = {
  available: true, format: "VRM", license: "CC0", bytes: 32768,
  modelCid: "Qm" + "a".repeat(44), previewCid: "Qm" + "b".repeat(44), modelSha256: "a".repeat(64),
  model: "https://example.org/model", thumbnail: "https://example.org/preview",
  name: "EYEWizard", collection_name: "100Avatars R2", author: "Polygonal-Mind", tags: ["number:42"],
};

describe("Ekza Hub public catalogue", () => {
  it("accepts only available CC0 VRMs with known integrity and bounded size", () => {
    for (const change of [
      { available: false }, { license: "personal" }, { format: "USDZ" }, { bytes: -1 }, { bytes: 16 * 1024 * 1024 + 1 },
      { modelCid: "../other" }, { previewCid: base.previewCid + "?query" }, { modelSha256: "missing" },
      { modelSha256: "d2370a5323ae34ab4ea825da454da89213da2a44ee339f0ed0c0fb1119a84dd5" },
    ]) assert.throws(() => parseHubCatalogue({ version: 1, items: [{ ...base, ...change }] }));
    assert.throws(() => parseHubCatalogue({ version: 2, items: [base] }));
  });

  it("uses CIDs for URLs and identity, even when names repeat", () => {
    const items = parseHubCatalogue({ version: 1, items: [null, base, base, { ...base, modelCid: base.previewCid }] });
    assert.equal(items.length, 2);
    assert.equal(items[0].preview, HUB_GATEWAY + base.previewCid);
    assert.equal(items[0].url, HUB_GATEWAY + base.modelCid);
    assert.equal(isHubReference(items[0].reference), true);
    assert.equal(isHubReference("https://example.org/a#ekza-hub"), false);
    assert.equal(isHubReference("ekza-v2:" + items[0].reference), false);
  });

  it("stores only a public Hub CID and never an imported or private URL", () => {
    const reference = HUB_GATEWAY + base.modelCid + "#ekza-hub";
    assert.equal(hubChoice(reference), "hub:" + base.modelCid);
    assert.equal(hubReference("hub:" + base.modelCid), reference);
    for (const value of ["blob:local", "https://example.test/test.vrm", reference + "?key=x",
      "hub:../../../model", "hub:" + base.modelCid + "/folder", "builtin:witch"]) {
      assert.equal(hubChoice(value), undefined);
      assert.equal(hubReference(value), undefined);
    }
  });

  it("combines name, tag, author and collection filters", () => {
    const items = parseHubCatalogue({ version: 1, items: [base] });
    assert.deepEqual(filterHubAvatars(items, "eye wizARD polygonalmind 42", "100Avatars R2"), items);
    assert.deepEqual(filterHubAvatars(items, "r2", ""), items);
    assert.deepEqual(filterHubAvatars(items, "wizard", "ToxSam"), []);
  });

  it("rejects a wrong GLB container, version or declared length", () => {
    const glb = Buffer.from("676c5446020000000c000000", "hex");
    checkHubModel(glb);
    assert.throws(() => checkHubModel(glb.subarray(0, 8)));
    for (const n of [0, 4, 8]) {
      const changed = Buffer.from(glb);
      changed[n] ^= 1;
      assert.throws(() => checkHubModel(changed));
    }
  });
});
