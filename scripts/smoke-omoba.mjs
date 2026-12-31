// Run against a local Space server with the real OMOBA practice build installed.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const base = process.env.BASE || "http://127.0.0.1:7103";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  locale: "en-US",
  viewport: { width: 852, height: 393 },
  hasTouch: true,
});
const errors = [];
page.on("pageerror", (e) => {
  console.log("error", e.message);
  errors.push(e.message);
});
page.on("console", (m) => {
  if (/panic|player.glb|space:\/\//i.test(m.text())) console.log(m.type(), m.text().slice(0, 320));
});
page.on("response", (r) => {
  if (r.url().includes("games/omoba") && (r.status() >= 400 || r.url().includes("wasm")))
    console.log("asset", r.status(), r.url());
});
await page.routeWebSocket("**/*", (s) => s.close());
await page.route("**/*", (route) => {
  const url = new URL(route.request().url());
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/socket.io/") ||
    url.pathname.startsWith("/_vercel/")
  )
    return route.abort();
  return url.origin === base || url.protocol === "blob:" || url.protocol === "data:"
    ? route.continue()
    : route.abort();
});
const shot = (name) =>
  process.env.EVIDENCE &&
  page.screenshot({ path: process.env.EVIDENCE + "-" + name + ".png", timeout: 12000 });
const button = (name) => page.getByRole("button", { name, exact: true });
try {
  await page.addInitScript(
    (id) => localStorage.setItem("ekza.avatar.default", id),
    process.env.AVATAR || "orbit-kitten"
  );
  await page.goto(base + "/space/1#omoba", { waitUntil: "domcontentloaded" });
  await button("Play").waitFor();
  await page.locator('html[data-ekza-scene="ready"][data-ekza-room="1"]').waitFor();
  await page.waitForTimeout(1400);
  await shot("lobby");
  assert.equal(page.frames().length, 1);
  await page.route("**/games/omoba/BUILD_INFO.json", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await button("Play").tap();
  await button("Retry").waitFor();
  assert.equal(page.frames().length, 1);
  await button("Retry").tap();
  await page.locator("iframe[title=OMOBA]").waitFor({ state: "attached" });
  const frame = page.frames().find((f) => f.parentFrame());
  const state = () =>
    frame.evaluate(() => {
      const api = window.__omobaPractice;
      return (
        api && {
          frames: api.omoba_practice_frames(),
          skin: api.omoba_space_status(),
          round: api.omoba_practice_round(),
          actions: api.omoba_practice_accepted_actions(),
          x: api.omoba_practice_x(),
          z: api.omoba_practice_z(),
        }
      );
    });
  await page.waitForFunction(
    () => ["match", "error"].includes(document.querySelector(".game-portal")?.dataset.status),
    null,
    { timeout: 160000 }
  );
  assert.equal(await page.locator(".game-portal").getAttribute("data-status"), "match");
  const start = await state();
  console.log("loaded", start);
  assert.equal(start.skin, 2);
  assert.equal(await page.locator("html").getAttribute("data-ekza-scene"), "ready");
  await shot("match");
  assert.equal(await frame.evaluate(() => document.activeElement?.id), "game");
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(720);
  await page.keyboard.up("ArrowUp");
  const keyboard = await state();
  console.log("keyboard", keyboard);
  assert.ok(Math.hypot(keyboard.x - start.x, keyboard.z - start.z) > 0.1);
  const stick = await frame.locator("#stick").boundingBox();
  assert.ok(stick);
  await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2);
  await page.mouse.down();
  await page.mouse.move(stick.x + stick.width - 6, stick.y + 10);
  await page.waitForTimeout(730);
  await page.mouse.up();
  await shot("run");
  const moved = await state();
  console.log("moved", moved);
  assert.ok(moved.frames > start.frames && Math.hypot(moved.x - keyboard.x, moved.z - keyboard.z) > 0.1);
  await frame.locator('[data-key="0"]').tap();
  await frame.waitForFunction(
    (n) => window.__omobaPractice.omoba_practice_accepted_actions() > n,
    start.actions,
    { timeout: 10000 }
  );
  await frame.locator("#menu").tap();
  await frame.locator("#hero").selectOption({ index: 2 });
  await frame.locator("#start").tap();
  await frame.waitForFunction((n) => window.__omobaPractice.omoba_practice_round() > n, start.round, {
    timeout: 10000,
  });
  assert.equal((await state()).skin, 2);
  await frame.locator("#menu").tap();
  await frame.getByText("Leave game", { exact: true }).tap();
  await button("Enter OMOBA").waitFor();
  await page.locator('html[data-ekza-scene="ready"]').waitFor();
  assert.equal(page.frames().length, 1);
  assert.equal(new URL(page.url()).hash, "");
  await button("Enter OMOBA").tap();
  await button("Play").waitFor();
  await button("Back to Portal Hall").tap();
  await button("Enter OMOBA").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS OMOBA avatar, movement, skill, class change, exit to same gate");
} catch (e) {
  await shot("failure");
  throw e;
} finally {
  await browser.close();
}
