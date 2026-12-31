// Run from the Space repository root with Playwright Firefox and a WebGL-capable display.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./testing/room-server.mjs";

const { firefox } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ envDir: false, build: { outDir: join(dir, "static") }, logLevel: "error" });
  const browser = await firefox.launch({
    headless: false,
    firefoxUserPrefs: { "webgl.force-enabled": true },
  });
  try {
    const page = await browser.newPage({ locale: "ru-RU" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const phase = (value) => page.locator('.rd-app[data-phase="' + value + '"]').waitFor();
    let classroomLoaded = false;
    await page.route("**/*", (route) => {
      const request = route.request();
      const target = new URL(request.url());
      if (target.origin !== url && !["data:", "blob:"].includes(target.protocol)) return route.abort();
      // Simulate a stale tab whose deferred chunks have disappeared after a release.
      if (classroomLoaded && ["script", "stylesheet"].includes(request.resourceType())) return route.abort();
      return route.continue();
    });
    await page.goto(url + "/space/1#academy", { waitUntil: "domcontentloaded" });
    await page.waitForSelector('html[data-ekza-scene="ready"]');
    await button("Играть в Перехват").waitFor();
    classroomLoaded = true;
    await button("Играть в Перехват").click();
    await phase("first");
    assert.equal(new URL(page.url()).hash, "#radar");
    await button("Первый замер").click();
    await phase("second");
    await button("Второй замер").click();
    await phase("decode");
    await button("∫ Лекторий").click();
    await button("Играть в Перехват").click();
    await phase("decode");
    classroomLoaded = false;
    await page.reload({ waitUntil: "domcontentloaded" });
    await phase("first");
    await button("Первый замер").click();
    await phase("second");
    assert.deepEqual(errors, []);
    console.log("Firefox passed radar entry without additional downloads, measurements, return and direct link.");
  } finally {
    await browser.close();
  }
});
