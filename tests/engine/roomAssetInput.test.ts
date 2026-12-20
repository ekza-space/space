import assert from "node:assert/strict";
import { test } from "node:test";
import { modelLabelFromUrl, normalizeModelUrl, roomLabel } from "../../src/features/world-builder/roomAssetInput";

test("model links preserve IPFS case and query parameters, labels use the decoded path only", () => {
  const ipfs = "ipfs://QmCaseSensitive/Диван.glb?version=2#scene";
  const value = normalizeModelUrl(" " + ipfs + " ");
  assert.ok(value?.startsWith("ipfs://QmCaseSensitive/"));
  assert.equal(modelLabelFromUrl(value!), "Диван");
  const url = "https://cdn.example/Blue%20sofa.gLTF?key=a/b";
  assert.equal(normalizeModelUrl(url), url);
  assert.equal(modelLabelFromUrl(url), "Blue sofa");
  assert.equal(modelLabelFromUrl("https://example.test/?name=hidden"), "Model");
  assert.equal(modelLabelFromUrl("https://example.test/50%.glb"), "50%");
});

test("the serialized room model URL and display name fit Rust byte limits", () => {
  const exact = "https://example.org/".padEnd(512, "a");
  assert.equal(normalizeModelUrl(exact), exact);
  assert.equal(normalizeModelUrl(exact + "a"), null);
  assert.equal(normalizeModelUrl("https://example.test/" + "я".repeat(90)), null);
  const label = "櫃".repeat(20) + "🪑";
  assert.equal(Buffer.byteLength(label), 64);
  assert.equal(modelLabelFromUrl("https://example.test/" + label + " More.glb"), label);
  assert.equal(roomLabel("a".repeat(63) + "🪑"), "a".repeat(63));
});

test("invalid and credentialed links never enter the public room document", () => {
  for (const raw of ["", "data:model/gltf-binary,foo", "file:///tmp/a", "http://example.test/a",
    "https://admin:password@example.test/a", "https://example.test/a\nb",
    "ipfs://", "ipfs:///path", "ipfs://../a", "ipfs://user@CID/test", "ipfs://CID:80/test"]) {
    assert.equal(normalizeModelUrl(raw), null, raw);
  }
});
