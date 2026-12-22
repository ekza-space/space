// Exercise two real guest builds on a single origin. Never route requests
// through Playwright here, as that would turn off the browser's HTTP cache.
import assert from "node:assert/strict";
import { readFile, rename, utimes } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withGuestCourse } from "./testing/guest-course.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");

async function open(context, url, html, roomCount) {
  const page = await context.newPage();
  const failures = [];
  page.on("pageerror", e => failures.push(e.message));
  page.on("response", res => {
    if (res.status() >= 400) failures.push(res.status() + " " + res.url());
  });
  try {
    const response = await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
    assert.equal(await response.text(), html, "a warm browser opened a stale guest page");
    assert.equal(response.headers()["cache-control"], "no-store");
    await page.waitForSelector('html[data-ekza-scene="ready"][data-ekza-room="1"]');
    await page.getByText("Online", { exact: true }).waitFor();
    await page.waitForFunction(() => performance.getEntriesByName("ekza:avatar").length > 0);
    assert.equal(await page.getByLabel("Choose space").locator("option").count(), roomCount);
    assert.deepEqual(failures, []);
    if (roomCount === 1 && context.browser().browserType().name() === "chromium") {
      const reused = await page.evaluate(() => performance.getEntriesByType("resource")
        .some(r => r.name.includes("/assets/three-") && r.encodedBodySize > 0 && r.transferSize === 0));
      assert.ok(reused, "unchanged Three.js must load from cache after upgrade");
    }
  } finally {
    await page.close();
  }
}

await withGuestCourse(async ({ url, outDir }) => {
  const saved = outDir + "-saved";
  const next = outDir + "-next";
  const original = await readFile(join(outDir, "index.html"), "utf8");
  process.env.VITE_SPACE_GUEST_ROOMS = "1@1";
  await build({ mode: "guest", build: { outDir: next }, logLevel: "error" });
  const changed = await readFile(join(next, "index.html"), "utf8");
  assert.notEqual(original, changed);
  // Archived bundles can have identical or decreasing last-modified times.
  const stamp = Math.floor(Date.now() / 1000) - 86400;
  for (const dir of [outDir, next]) await utimes(join(dir, "index.html"), stamp, stamp);
  const cachePolicy = async path => (await fetch(url + path, { method: "HEAD" })).headers.get("cache-control");
  const entry = original.match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
  assert.equal(await cachePolicy(entry), "public, max-age=31536000, immutable");
  assert.equal(await cachePolicy("/avatars/defaults/orbit.glb"), "no-cache");
  assert.equal(await cachePolicy("/assets/gone-12345678.js"), "no-store");
  assert.equal(await cachePolicy("/health"), null);
  const desktop = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  let mobile;
  try {
    mobile = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
    const contexts = await Promise.all([desktop.newContext(), mobile.newContext({ isMobile: true, hasTouch: true })]);
    for (const ctx of contexts) await open(ctx, url, original, 2);
    await rename(outDir, saved);
    await rename(next, outDir);
    for (const ctx of contexts) await open(ctx, url, changed, 1);
    console.log("PASS Chromium and WebKit warm upgrade with identical timestamps");
    await rename(outDir, next);
    await rename(saved, outDir);
    for (const ctx of contexts) await open(ctx, url, original, 2);
    console.log("PASS Chromium and WebKit warm rollback with original approved rooms");
  } finally {
    await mobile?.close();
    await desktop.close();
  }
}, "1@1,2@0");
