import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  DEFAULT_AVATAR_ATTRIBUTION,
  DEFAULT_AVATARS,
  getDefaultAvatarUrl,
  getGuestAvatarUrl,
  setAvatarOwner,
  getSessionAvatarOverride,
  selectDefaultAvatar,
  shareableAvatarUrl,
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
const spaceSceneSource = readFileSync(
  join(process.cwd(), "src", "components", "scenes", "SpaceScene.tsx"),
  "utf8"
);
const ekzaSource = readFileSync(
  join(process.cwd(), "src", "components", "ekza.tsx"),
  "utf8"
);
const pickerSource = readFileSync(
  join(process.cwd(), "src", "features", "avatar", "DefaultAvatarPicker.tsx"),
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
  it("keeps guest appearance, URL imports and files separate across accounts", () => {
    const localStorage = new MemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: Object.assign(new EventTarget(), { localStorage }), configurable: true,
    });
    try {
      localStorage.setItem("ekza.avatar.default", "witch");
      localStorage.setItem("ekza.avatar.customUrl", "https://old.example.test/legacy.vrm");
      assert.equal(getGuestAvatarUrl(), "/avatars/defaults/witch.glb");
      setAvatarOwner("first");
      assert.equal(getDefaultAvatarUrl(), "/avatars/defaults/orbit.glb");
      setCustomAvatarUrl("https://first.example.test/model.vrm");
      setSessionAvatarOverride("blob:temporary");
      setAvatarOwner("second");
      assert.equal(getSessionAvatarOverride(), null);
      assert.equal(getDefaultAvatarUrl(), "/avatars/defaults/orbit.glb");
      selectDefaultAvatar("astronaut");
      setAvatarOwner("first");
      assert.equal(getDefaultAvatarUrl(), "https://first.example.test/model.vrm");
      setAvatarOwner(undefined);
      assert.equal(getGuestAvatarUrl(), "/avatars/defaults/witch.glb");
    } finally {
      setAvatarOwner(undefined);
      Reflect.deleteProperty(globalThis, "window");
    }
  });

  it("isolates model suspension and retains the previous presentation", () => {
    assert.match(
      characterSource,
      /useDeferredValue\(requestedAvatarPresentation\)/
    );
    assert.match(
      characterSource,
      /requestedAvatarPresentation\.url !== readyAvatarUrl/
    );
    assert.match(characterSource, /onAvatarLoadingChange\(avatarLoading\)/);
    assert.match(characterSource, /strictLocalAvatar \? null : <BackupAvatar/);
    assert.match(characterSource, /requestedAvatarPresentation\.url !== failedAvatarUrl/);
    assert.match(characterSource, /<Suspense fallback=\{placeholder\}>[\s\S]*?<AvatarReadyReporter[\s\S]*?<\/Suspense>/);
    assert.equal(
      characterSource.match(/<AvatarReadyReporter/g)?.length,
      1,
      "the primary model reports readiness, the shared local/remote fallback must not"
    );
    assert.doesNotMatch(characterSource, /<Html/);
    assert.match(playerSource, /onAvatarLoadingChange=\{onAvatarLoadingChange\}/);
    assert.match(spaceSceneSource, /onAvatarLoadingChange=\{onAvatarLoadingChange\}/);
    assert.match(ekzaSource, /onAvatarLoadingChange=\{setAvatarLoading\}/);
    assert.match(ekzaSource, /avatarLoading &&/);
    assert.match(ekzaSource, /Loading avatar…/);
    assert.match(ekzaSource, /role="status"/);
    assert.doesNotMatch(playerSource, /key=\{charPath\}/);
  });

  it("keeps Ekza and the bundled CC0 collection credited separately", () => {
    const manifest = JSON.parse(
      readFileSync(
        join(process.cwd(), "public", "avatars", "defaults", "manifest.json"),
        "utf8"
      )
    ) as {
      avatars: Array<{
        slug: string;
        display_name: string;
        collection: string;
        author: string;
        license: string | null;
        source_url: string;
      }>;
    };

    assert.equal(DEFAULT_AVATARS.length, manifest.avatars.length);
    for (const avatar of DEFAULT_AVATARS) {
      const record = manifest.avatars.find((candidate) => candidate.slug === avatar.id);
      assert.ok(record, `missing attribution manifest entry for ${avatar.id}`);
      assert.equal(avatar.name, record.display_name);
      assert.equal(avatar.collection, record.collection);
      assert.equal(avatar.author, record.author);
      assert.equal(avatar.license, record.license);
      assert.equal(avatar.sourceUrl, record.source_url);
    }

    assert.match(pickerSource, /Orbit, Orbit Kitten and their animations by Ekza/);
    assert.equal(DEFAULT_AVATARS[0].id, "orbit");
    assert.equal(DEFAULT_AVATARS[0].license, null);
    assert.equal(DEFAULT_AVATAR_ATTRIBUTION.license, "CC0");
    assert.match(pickerSource, /DEFAULT_AVATAR_ATTRIBUTION\.author/);
    assert.match(pickerSource, /DEFAULT_AVATAR_ATTRIBUTION\.license/);
    assert.match(pickerSource, /DEFAULT_AVATAR_ATTRIBUTION\.sourceUrl/);
    assert.match(pickerSource, /Quaternius/);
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
      assert.equal(getDefaultAvatarUrl(), "/avatars/defaults/orbit.glb");
      testWindow.localStorage.setItem("ekza.avatar.default", "removed-id");
      assert.equal(getDefaultAvatarUrl(), "/avatars/defaults/orbit.glb");
      testWindow.localStorage.setItem("ekza.avatar.default", "witch");
      assert.equal(getDefaultAvatarUrl(), "/avatars/defaults/witch.glb");
      setCustomAvatarUrl("https://example.com/custom.vrm");
      setSessionAvatarOverride("blob:custom-avatar");

      let changeCount = 0;
      const unsubscribe = subscribeAvatarChange(() => {
        changeCount += 1;
      });
      const nextAvatar = DEFAULT_AVATARS[0];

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

  it("keeps files local and replaces the active file with a saved URL in one change", t => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
    const localStorage = new MemoryStorage();
    Object.defineProperty(globalThis, "window", {
      configurable: true, value: Object.assign(new EventTarget(), { localStorage }),
    });
    const released: string[] = [];
    t.mock.method(URL, "revokeObjectURL", (url: string) => { released.push(url); });
    const changes: string[] = [];
    const unsubscribe = subscribeAvatarChange(() => changes.push(getDefaultAvatarUrl()));
    try {
      const link = "https://example.com/model.vrm";
      setSessionAvatarOverride("blob:first");
      setSessionAvatarOverride("blob:second");
      assert.equal(getDefaultAvatarUrl(), "blob:second");
      assert.equal(localStorage.getItem("ekza.avatar.customUrl"), null);
      assert.equal(shareableAvatarUrl(getDefaultAvatarUrl()), DEFAULT_AVATARS[0].url);
      assert.equal(shareableAvatarUrl("data:model/gltf-binary;base64,AAAA"), DEFAULT_AVATARS[0].url);
      setCustomAvatarUrl(link);
      assert.equal(getDefaultAvatarUrl(), link);
      assert.equal(shareableAvatarUrl(link), link);
      assert.deepEqual(changes, ["blob:first", "blob:second", link]);
      assert.deepEqual(released, ["blob:first", "blob:second"]);
      setSessionAvatarOverride("blob:third");
      selectDefaultAvatar(DEFAULT_AVATARS[1].id);
      assert.deepEqual(released, ["blob:first", "blob:second", "blob:third"]);
    } finally {
      unsubscribe();
      setSessionAvatarOverride(null);
      if (previous) Object.defineProperty(globalThis, "window", previous);
      else Reflect.deleteProperty(globalThis, "window");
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
