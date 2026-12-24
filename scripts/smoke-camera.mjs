// Inspect the transforms actually submitted to Three, including frames
// between physics steps. No debug instrumentation ships to players.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const mobile = process.argv.includes("--webkit");
await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  const browser = mobile
    ? await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE })
    : await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
  try {
    const page = await browser.newPage(mobile
      ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1100, height: 720 } });
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const u = new URL(route.request().url());
      if (u.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
      return u.origin === url || ["blob:", "data:"].includes(u.protocol) ? route.continue() : route.abort();
    });
    await page.addInitScript(() => {
      window.samples = [];
      window.__THREE_DEVTOOLS__ = new EventTarget();
      window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: scene }) => {
        if (!scene.isScene) return;
        const before = scene.onBeforeRender;
        scene.onBeforeRender = function (gl, root, camera, target) {
          before.apply(this, arguments);
          if (target || !camera.isPerspectiveCamera) return;
          const body = root.getObjectByProperty("ccd", true);
          if (!body) return;
          const pos = camera.position.clone().setFromMatrixPosition(body.matrixWorld);
          const x = pos.clone().project(camera).x * gl.domElement.clientWidth / 2;
          window.samples.push({ x, world: pos.x, camera: camera.position.x });
        };
      });
    });
    const results = [];
    for (const hash of ["", "#world=3", "#forest", "#run=sunset"]) {
      await page.goto(url + "/space/1" + hash, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('html[data-ekza-scene="ready"]');
      await page.waitForFunction(() => window.samples.length >= 12);
      await page.waitForTimeout(550);
      await page.evaluate(() => { window.samples = []; });
      for (const key of ["d", "a", "d", "a"]) {
        await page.keyboard.down(key);
        await page.waitForTimeout(key === "a" ? 350 : 260);
        await page.keyboard.up(key);
      }
      await page.keyboard.down("w");
      await page.keyboard.down("d");
      await page.waitForTimeout(220);
      await page.keyboard.up("d");
      await page.keyboard.up("w");
      await page.waitForTimeout(300);
      const frames = await page.evaluate(() => window.samples);
      const spread = field => Math.max(...frames.map(f => f[field])) - Math.min(...frames.map(f => f[field]));
      const wobble = Math.max(...frames.map(f => Math.abs(f.x)));
      console.log(hash || "hall", frames.length, "frames, lateral displacement", spread("world").toFixed(2),
        "camera", spread("camera").toFixed(2), "peak drift", wobble.toFixed(3), "px");
      results.push({ hash, wobble, travel: spread("world"), camera: spread("camera") });
    }
    assert.deepEqual(errors, []);
    for (const { hash, wobble, travel, camera } of results) {
      assert.ok(travel > 0.5 && camera > 0.5, "must move in " + hash);
      assert.ok(wobble < 0.5, "player drifted in " + (hash || "hall"));
    }
  } finally {
    await browser.close();
  }
});
