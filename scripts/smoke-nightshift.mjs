// Run the production client with disposable local rooms. No public server writes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { withPortalServer } from "./testing/portal-server.mjs";
const { chromium, webkit } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright-core",
);

const frame = ".published-game iframe";

async function privateLobby(page, game, url) {
  await game.getByRole("button", { name: "Play 2v2" }).click();
  await game.getByLabel("Call sign").fill("Reef");
  await game.getByRole("button", { name: "Create private room" }).click();
  const code = await game.locator(".nl-invite code").innerText();
  assert.match(code, /^main\.[2-9A-HJ-NP-Z]{12}$/);
  // A second tab exercises the invitation route and the host-owned arena
  // socket, including round trips from the iframe over its private port.
  const guest = await page.context().newPage();
  try {
    await guest.goto(url + "/space/1#nightshift=" + code, { waitUntil: "domcontentloaded" });
    const peer = guest.frameLocator(frame);
    await peer.getByText("Reef", { exact: true }).waitFor();
    assert.equal(await peer.locator(".nl-invite code").innerText(), code);
    await peer.getByRole("button", { name: "I’m ready" }).click();
    await game.locator('.nl-seat[data-me="false"][data-ready="true"]').waitFor();
    await guest.getByRole("button", { name: "Game menu" }).click();
    await guest.getByRole("button", { name: "Back to Portal Hall" }).click();
    await guest.locator(frame).waitFor({ state: "detached" });
    await game.getByText("1/4 players · 0 ready", { exact: true }).waitFor();
    console.log("PASS private lobby, invitation, ready and host exit");
  } finally { await guest.close(); }
}

async function play(url, touch) {
  const browser = touch
    ? await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE })
    : await chromium.launch({
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
        channel: "chromium",
        args: process.env.ACADEMY_VULKAN
          ? ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan", "--disable-vulkan-surface", "--enable-features=Vulkan", "--enable-gpu"]
          : process.platform === "darwin" ? ["--use-gl=angle", "--use-angle=metal"] : [],
      });
  try {
    const context = await browser.newContext(
      touch
        ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1440, height: 810 } },
    );
    context.setDefaultTimeout(18000);
    const page = await context.newPage();
    const errors = [];
    context.on("weberror", (e) => errors.push(e.error().message));
    context.on("console", (m) => {
      if (/shader error|THREE.WebGLProgram|GL_INVALID_|framebuffer is incomplete/i.test(m.text()))
        errors.push(m.text().slice(0, 275));
    });
    await context.route("**/*", (r) => {
      const target = new URL(r.request().url());
      if (target.pathname.startsWith("/_vercel/")) return r.fulfill({ status: 204 });
      return target.origin === url || ["blob:", "data:"].includes(target.protocol) ? r.continue() : r.abort();
    });
    await context.routeWebSocket("**/*", (socket) => {
      if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
      socket.connectToServer();
    });
    const game = page.frameLocator(frame);
    const button = (name) => game.getByRole("button", { name, exact: true });
    const hostButton = (name) => page.getByRole("button", { name, exact: true });
    const activate = (item) => (touch ? item.tap() : item.click());
    const tap = (name) => activate(button(name));
    const hostTap = (name) => activate(hostButton(name));
    const capture = async (suffix) => {
      if (!process.env.NIGHTSHIFT_SHOTS) return;
      await page.screenshot({
        path: join(process.env.NIGHTSHIFT_SHOTS, (touch ? "mobile" : "desktop") + suffix + ".png"),
      });
    };
    await page.goto(url + (touch ? "/" : "/space/1#nightshift"), { waitUntil: "domcontentloaded" });
    if (touch) {
      await hostButton("Portal map").waitFor();
      assert.equal(await page.getByText(/Nightshift/).count(), 0);
      await hostTap("Portal map");
      await hostButton("Nightshift").waitFor();
      await capture("-map");
      await hostTap("Nightshift");
    }
    await button("Deploy").waitFor();
    await game.locator("canvas").waitFor();
    const iframe = page.locator(frame);
    assert.equal(await iframe.getAttribute("sandbox"), "allow-scripts allow-pointer-lock");
    assert.equal(await game.locator("body").evaluate(() => window.origin), "null");
    assert.equal(await page.locator(".ns").count(), 0);
    await page.waitForSelector('html[data-ekza-scene="ready"]');
    await page.waitForTimeout(800);
    await capture("-menu");
    await tap("Make Orbit Kitten jump");
    await game.locator('.ns-kitten [data-hop="true"]').waitFor();
    await page.waitForTimeout(735);
    await capture("-jump");
    await tap("Mute sound");
    await tap("Enable sound");
    await tap("Deploy");
    await button("Pause").waitFor();
    await game.locator(".ns-radar circle[fill='#ff6b43']").first().waitFor({ state: "attached" });
    await game.locator('.ns-radar circle[aria-label="Orbit Kitten"]').waitFor();
    await capture("");
    if (!touch) {
      // Full Chromium exercises Pointer Lock. The shell may block this API.
      const locked = await game.locator("body").evaluate(() => !!document.pointerLockElement);
      console.log("Mouse capture", locked);
      await page.mouse.down();
      await game.getByText("1 / 5 DOWN", { exact: true }).waitFor({ timeout: 4000 });
      await page.mouse.up();
      await page.keyboard.press("r");
      await game.locator(".ns-progress").waitFor();
      await game.locator(".ns-ammo strong").filter({ hasText: /^30$/ }).waitFor();
      await page.keyboard.press("2");
      await game.locator(".ns-ammo").getByText("AWP", { exact: true }).waitFor();
      await page.mouse.down({ button: "right" });
      await game.locator(".ns-optic").waitFor();
      await page.mouse.up({ button: "right" });
      await game.locator(".ns-optic").waitFor({ state: "detached" });
      await capture("-rifle");
      await page.keyboard.press("g");
      await game.getByText("Frag × 1", { exact: false }).waitFor();
      const before = await game.locator(".ns-radar g").getAttribute("transform");
      await page.keyboard.down("w");
      await page.waitForTimeout(340);
      await page.keyboard.up("w");
      assert.notEqual(await game.locator(".ns-radar g").getAttribute("transform"), before);
      await page.keyboard.press("Escape");
    } else {
      await game.locator(".ns-covered").waitFor({ timeout: 5000 });
      await capture("-cover");
      await tap("Fire");
      await game.locator(".ns-ammo strong").filter({ hasText: /^[12]?\d$/ }).waitFor();
      await tap("Reload");
      await game.locator(".ns-ammo strong").filter({ hasText: /^30$/ }).waitFor();
      await page.setViewportSize({ width: 844, height: 390 });
      await tap("Switch weapon");
      await page.waitForTimeout(425);
      await capture("-wide");
      await tap("Aim");
      await game.locator(".ns-optic").waitFor();
      await capture("-optic");
      await tap("Aim");
      await tap("Throw grenade");
      assert.equal(await button("Throw grenade").innerText(), "1");
      await tap("Pause");
    }
    await button("Resume").waitFor();
    await tap("Resume");
    await button("Pause").waitFor();
    await game.locator("body").evaluate(() => window.dispatchEvent(new Event("blur")));
    await button("Resume").waitFor();
    await tap("Back to Portal Hall");
    await iframe.waitFor({ state: "detached" });
    await hostButton("Portal map").waitFor();
    assert.equal(new URL(page.url()).hash, "");
    assert.equal(await page.locator(".ns").count(), 0);
    assert.equal(await page.locator("canvas").count(), 1);
    assert.equal(await page.evaluate(() => !!document.pointerLockElement), false);
    await hostButton("Enter Nightshift").waitFor();
    await hostTap("Portal map");
    await hostTap("Games");
    await hostButton("Play Nightshift").waitFor();
    await capture("-shelf");
    await hostTap("Play Nightshift");
    await button("Deploy").waitFor();
    if (!touch) await privateLobby(page, game, url);
    await hostTap("Game menu");
    await hostTap("Back to Portal Hall");
    await iframe.waitFor({ state: "detached" });
    await hostButton("Enter Nightshift").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      touch ? "WebKit touch, portrait and landscape" : "Chromium Games, keyboard and mouse",
      "Orbit Kitten, fire, reload, scope, grenade, pause, resume, blur and return",
    );
  } finally {
    await browser.close();
  }
}

await withPortalServer(async ({ url }) => {
  for (const touch of [false, true]) await play(url, touch);
});
