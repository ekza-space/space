import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_WORLD_AVATAR_HEIGHT,
  avatarHeightScaleFromTraits,
  normalizeAvatarHeightScale,
  resolveAvatarWorldHeight,
} from "../../src/engine/avatar/height";

describe("avatar height policy", () => {
  it("uses a human-scale world baseline", () => {
    assert.equal(DEFAULT_WORLD_AVATAR_HEIGHT, 2.5);
    assert.equal(resolveAvatarWorldHeight(), 2.5);
  });

  it("composes stable avatar height with temporary instance scale", () => {
    assert.ok(
      Math.abs(
        resolveAvatarWorldHeight({
          avatarHeightScale: 0.9,
          instanceScale: 1.5,
        }) - 3.375
      ) < 1e-10
    );
  });

  it("clamps invalid or untrusted model metadata", () => {
    assert.equal(normalizeAvatarHeightScale("giant"), 1);
    assert.equal(normalizeAvatarHeightScale(0), 0.5);
    assert.equal(normalizeAvatarHeightScale(99), 2);
  });

  it("reads only explicit height-scale NFT traits", () => {
    assert.equal(
      avatarHeightScaleFromTraits([
        { traitType: "Height Scale", value: "1.08" },
      ]),
      1.08
    );
    assert.equal(
      avatarHeightScaleFromTraits([{ traitType: "Height", value: 180 }]),
      undefined
    );
  });
});
