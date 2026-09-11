import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement, Fragment } from "react";
import SceneErrorBoundary from "../../src/components/SceneErrorBoundary";
import {
  applyStudioRenderEvent, avatarFallbackUrl, closeStudioPreviewUrl,
  resolveStudioReturnUrl, STUDIO_RENDER_ERROR, type StudioRenderState,
} from "../../src/features/profile/studioAvatarPresentation";

// Core already ships react-dom, but does not install its optional type package.
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup(element: ReturnType<typeof createElement>): string;
};

describe("Studio preview presentation", () => {
  it("accepts only configured secure or local web destinations without hidden credentials or queries", () => {
    for (const value of ["https://avatar.ekza.io/studio", "http://127.0.0.1:5188/studio", "http://192.168.1.4:5188/studio", "http://[::1]:5188/studio"])
      assert.equal(resolveStudioReturnUrl(value), value);
    for (const value of [undefined, "", "/studio", "//evil.example/studio", "javascript:alert(1)", "data:text/html,test", "http://public.example/studio", "https://user:pass@avatar.ekza.io/studio", "https://avatar.ekza.io/studio?returnTo=https://evil.example", "https://avatar.ekza.io/studio#x"])
      assert.equal(resolveStudioReturnUrl(value), null);
  });

  it("closes only the current preview and never follows a query return URL", () => {
    const result = new URL(closeStudioPreviewUrl("https://space.example/space/1?studioAvatar=id&studioApi=https://registry.example/v1/studio&returnTo=https://evil.example&quality=low#camera"));
    assert.equal(result.origin, "https://space.example");
    assert.equal(result.pathname, "/space/1");
    assert.equal(result.searchParams.has("studioAvatar"), false);
    assert.equal(result.searchParams.has("studioApi"), false);
    assert.equal(result.searchParams.get("quality"), "low");
    assert.equal(result.hash, "#camera");
  });

  it("does not substitute a default model in strict preview, but preserves legacy fallback", () => {
    assert.equal(avatarFallbackUrl(true, "blob:approved", "/default.glb"), null);
    assert.equal(avatarFallbackUrl(false, "blob:approved", "/default.glb"), "/default.glb");
    assert.equal(avatarFallbackUrl(false, "/default.glb", "/default.glb"), null);
    assert.equal(avatarFallbackUrl(false, "broken", ""), null);
  });

  it("offers a Studio recovery destination on whole-scene failure without sending guests to minting", () => {
    const recovery = (studioReturnUrl?: string | null) => {
      const boundary = new SceneErrorBoundary({ children: null, studioReturnUrl });
      boundary.state = { error: new Error("Error creating WebGL context") };
      return renderToStaticMarkup(createElement(Fragment, null, boundary.render()));
    };
    const studio = recovery("http://127.0.0.1:5188/studio");
    assert.match(studio, /Back to Studio/);
    assert.match(studio, /href="http:\/\/127.0.0.1:5188\/studio"/);
    assert.doesNotMatch(studio, /\/mint|Minting/);
    const unconfigured = recovery(null);
    assert.match(unconfigured, /Reload/);
    assert.doesNotMatch(unconfigured, /\/mint|Minting/);
    assert.match(recovery(), /href="\/mint"/);
  });

  it("separates verified bytes from successful model rendering", () => {
    const state: StudioRenderState = { objectUrl: "blob:approved", renderStatus: "rendering", error: null };
    const ready = applyStudioRenderEvent(state, { objectUrl: state.objectUrl, status: "ready" });
    assert.equal(state.renderStatus, "rendering");
    assert.equal(ready.renderStatus, "ready");
    const failed = applyStudioRenderEvent(state, { objectUrl: state.objectUrl, status: "error" });
    assert.equal(failed.renderStatus, "error");
    assert.equal(failed.error, STUDIO_RENDER_ERROR);
    assert.equal(applyStudioRenderEvent(failed, { objectUrl: state.objectUrl, status: "ready" }), failed);
  });

  it("ignores stale successes and failures after URL changes or a retry", () => {
    const state: StudioRenderState = { objectUrl: "blob:second", renderStatus: "rendering", error: null };
    for (const status of ["ready", "error"] as const) {
      assert.equal(applyStudioRenderEvent(state, { objectUrl: "blob:first", status }), state);
      assert.equal(applyStudioRenderEvent(state, { objectUrl: "", status }), state);
    }
    const pending: StudioRenderState = { objectUrl: "", renderStatus: "idle", error: null };
    assert.equal(applyStudioRenderEvent(pending, { objectUrl: "blob:first", status: "ready" }), pending);
  });

  it("wires strict rendering to the local player only and suppresses the pending placeholder", () => {
    const source = (path: string) => readFileSync(join(process.cwd(), "src", path), "utf8");
    const character = source("components/character.tsx");
    assert.match(character, /strictAvatar && isLocalPlayer/);
    assert.match(character, /strictLocalAvatar \? requestedAvatarPresentation : deferredPresentation/);
    assert.match(character, /<AvatarLoadBoundary[\s\S]*?<AvatarReadyReporter[\s\S]*?<\/AvatarLoadBoundary>/);
    assert.match(source("components/player.tsx"), /strictAvatar \? null :/);
    const scene = source("components/scenes/SpaceScene.tsx");
    assert.equal(scene.match(/strictAvatar=\{strictAvatar\}/g)?.length, 1);
    assert.match(scene, /<Player[\s\S]*?strictAvatar=\{strictAvatar\}/);
    const hook = source("features/profile/useStudioAvatar.ts");
    assert.equal(hook.match(/previous.requestKey === requestKey/g)?.length, 2);
    assert.match(hook, /state.requestKey === requestKey/);
    const header = source("components/header.tsx");
    const studioHeader = header.slice(header.indexOf("if (studioPreview)"), header.indexOf("if (mobileUi)"));
    assert.match(studioHeader, /VITE_STUDIO_URL/);
    assert.match(studioHeader, /SceneSelector/);
    assert.doesNotMatch(studioHeader, /SolanaConnectButton|NetworkSwitcher|AvatarPickerButton|\/mint|searchParams/);
  });
});
