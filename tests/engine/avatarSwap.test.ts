import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  DEFAULT_AVATARS,
  getDefaultAvatarUrl,
  selectDefaultAvatar,
  setCustomAvatarUrl,
  setSessionAvatarOverride,
  subscribeAvatarChange,
} from "../../src/features/avatar/defaultAvatars";

const characterSource = readFileSync(
  join(process.cwd(), "src", "components", "character.tsx"),
  "utf8"
);
const playerSource = readFileSync(
  join(process.cwd(), "src", "components", "player.tsx"),
  "utf8"
);
const demoHeroSource = readFileSync(
  join(process.cwd(), "src", "components", "scenes", "DemoHeroScene.tsx"),
  "utf8"
);

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

describe("avatar swapping", () => {
  it("isolates model suspension and retains the previous presentation", () => {
    assert.match(
      characterSource,
      /useDeferredValue\(requestedAvatarPresentation\)/
    );
    assert.equal(
      characterSource.match(
        /<Suspense fallback=\{null\}>\s*<AvatarLoadBoundary/g
      )?.length,
      2,
      "local and remote avatars must both suspend below the world boundary"
    );
    assert.doesNotMatch(playerSource, /key=\{charPath\}/);
  });

  it("selects a bundled avatar with one externally visible store change", () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const eventTarget = new EventTarget();
    const testWindow = Object.assign(eventTarget, {
      localStorage: new MemoryStorage(),
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: testWindow,
    });

    try {
      setCustomAvatarUrl("https://example.com/custom.vrm");
      setSessionAvatarOverride("blob:custom-avatar");

      let changeCount = 0;
      const unsubscribe = subscribeAvatarChange(() => {
        changeCount += 1;
      });
      const nextAvatar = DEFAULT_AVATARS[1];

      selectDefaultAvatar(nextAvatar.id);

      unsubscribe();
      assert.equal(changeCount, 1);
      assert.equal(getDefaultAvatarUrl(), nextAvatar.url);
    } finally {
      if (previousWindow) {
        Object.defineProperty(globalThis, "window", previousWindow);
      } else {
        Reflect.deleteProperty(globalThis, "window");
      }
    }
  });

  it("keeps demo2 avatars on the authored Space presentation scale", () => {
    assert.match(
      demoHeroSource,
      /readNum\("youScale", SPACE_AVATAR_INSTANCE_SCALE\)/
    );
    assert.match(
      demoHeroSource,
      /readNum\("wangScale", SPACE_AVATAR_INSTANCE_SCALE\)/
    );
    assert.match(
      demoHeroSource,
      /<InteractionCatcher[\s\S]*?wangScale=\{tune\.wangScale\}/
    );
    assert.match(
      demoHeroSource,
      /resolveAvatarWorldHeight\(\{ instanceScale: wangScale \}\)/
    );
  });
});
