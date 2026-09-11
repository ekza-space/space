import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSpaceGrant, isSpaceSupport } from "../../src/features/avatar/purchasedAvatarPolicy";

const support = { projectId: "ekza-space", platform: "universal", profile: "vrm-humanoid-v0", status: "approved", rendition: { format: "vrm0", sha256: "a".repeat(64) } };
const expected = { wallet: "buyer", avatarId: "canonical-template", mint: "owned-mint" };
const now = Date.parse("2026-09-11T00:00:00Z");
const grant = { ...expected, support, expiresAt: "2026-09-11T00:01:00Z" };

describe("purchased avatar activation", () => {
  it("accepts an unexpired owner grant for a known renderer profile", () => {
    assert.doesNotThrow(() => assertSpaceGrant(grant, expected, now));
    assert.equal(isSpaceSupport({ ...support, profile: "vrm-humanoid-v1", rendition: { ...support.rendition, format: "vrm1" } }), true);
  });
  it("rejects substituted wallet, token instance or canonical template", () => {
    for (const field of ["wallet", "mint", "avatarId"] as const) {
      assert.throws(() => assertSpaceGrant({ ...grant, [field]: "another" }, expected, now), /did not match/);
    }
  });
  it("rejects other projects, unknown profiles and mismatched formats before download", () => {
    for (const mutation of [{ projectId: "omoba" }, { platform: "ios" }, { profile: "future-rig-v9" }, { status: "draft" }, { rendition: { ...support.rendition, format: "glb" } }]) {
      assert.throws(() => assertSpaceGrant({ ...grant, support: { ...support, ...mutation } }, expected, now), /not supported/);
    }
  });
  it("rejects expired and malformed grants even if the model checksum matches", () => {
    for (const expiresAt of ["2026-09-11T00:00:00Z", "invalid", "2026-09-10T23:59:59Z"]) {
      assert.throws(() => assertSpaceGrant({ ...grant, expiresAt }, expected, now), /expired/);
    }
  });
});
