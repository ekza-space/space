// Run the production client with disposable local rooms. No public server writes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./testing/room-server.mjs";
const { chromium, webkit } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright-core",
);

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
    const page = await browser.newPage(
      touch
        ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1440, height: 810 } },
    );
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (/shader error|THREE.WebGLProgram|GL_INVALID_|framebuffer is incomplete/i.test(m.text()))
        errors.push(m.text().slice(0, 275));
    });
    await page.route("**/*", (r) => {
      const target = new URL(r.request().url());
      if (target.pathname.startsWith("/_vercel/")) return r.fulfill({ status: 204 });
      return target.origin === url || ["blob:", "data:"].includes(target.protocol) ? r.continue() : r.abort();
    });
    await page.routeWebSocket("**/*", (socket) => {
      if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
      socket.connectToServer();
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const tap = (name) => (touch ? button(name).tap() : button(name).click());
    const capture = async (suffix) => {
      if (!process.env.NIGHTSHIFT_SHOTS) return;
      await page.screenshot({
        path: join(process.env.NIGHTSHIFT_SHOTS, (touch ? "mobile" : "desktop") + suffix + ".png"),
      });
    };
    await page.goto(url + (touch ? "/" : "/space/1#nightshift"), { waitUntil: "domcontentloaded" });
    if (touch) {
      await button("Portal map").waitFor();
      assert.equal(await page.getByText(/Nightshift/).count(), 0);
      await tap("Portal map");
      await button("Nightshift").waitFor();
      await capture("-map");
      await tap("Nightshift");
    }
    await button("Deploy").waitFor();
    await page.waitForSelector('html[data-ekza-scene="ready"]');
    await page.waitForTimeout(800);
    await capture("-menu");
    await tap("Make Orbit Kitten jump");
    await page.locator('.ns-kitten [data-hop="true"]').waitFor();
    await page.waitForTimeout(735);
    await capture("-jump");
    await tap("Mute sound");
    await tap("Enable sound");
    await tap("Deploy");
    await button("Pause").waitFor();
    await page.waitForFunction(() => document.querySelector(".ns-radar circle[fill='#ff6b43']"));
    await page.locator('.ns-radar circle[aria-label="Orbit Kitten"]').waitFor();
    await capture("");
    if (!touch) {
      // Full Chromium exercises Pointer Lock. The shell may block this API.
      const locked = await page.evaluate(() => !!document.pointerLockElement);
      console.log("Mouse capture", locked);
      await page.mouse.down();
      await page.getByText("1 / 5 DOWN", { exact: true }).waitFor({ timeout: 4000 });
      await page.mouse.up();
      await page.keyboard.press("r");
      await page.locator(".ns-progress").waitFor();
      await page.waitForFunction(() => document.querySelector(".ns-ammo strong")?.textContent === "30");
      await page.keyboard.press("2");
      await page.locator(".ns-ammo").getByText("AWP", { exact: true }).waitFor();
      await page.mouse.down({ button: "right" });
      await page.locator(".ns-optic").waitFor();
      await page.mouse.up({ button: "right" });
      await page.locator(".ns-optic").waitFor({ state: "detached" });
      await capture("-rifle");
      await page.keyboard.press("g");
      await page.getByText("Frag × 1", { exact: false }).waitFor();
      const before = await page.locator(".ns-radar g").getAttribute("transform");
      await page.keyboard.down("w");
      await page.waitForTimeout(340);
      await page.keyboard.up("w");
      assert.notEqual(await page.locator(".ns-radar g").getAttribute("transform"), before);
      await page.keyboard.press("Escape");
    } else {
      await page.locator(".ns-covered").waitFor({ timeout: 5000 });
      await capture("-cover");
      await tap("Fire");
      await page.waitForFunction(() => Number(document.querySelector(".ns-ammo strong")?.textContent) < 30);
      await tap("Reload");
      await page.waitForFunction(() => document.querySelector(".ns-ammo strong")?.textContent === "30");
      await page.setViewportSize({ width: 844, height: 390 });
      await tap("Switch weapon");
      await page.waitForTimeout(425);
      await capture("-wide");
      await tap("Aim");
      await page.locator(".ns-optic").waitFor();
      await capture("-optic");
      await tap("Aim");
      await tap("Throw grenade");
      assert.equal(await button("Throw grenade").innerText(), "1");
      await tap("Pause");
    }
    await button("Resume").waitFor();
    await tap("Resume");
    await button("Pause").waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await button("Resume").waitFor();
    await tap("Back to Portal Hall");
    await button("Portal map").waitFor();
    assert.equal(new URL(page.url()).hash, "");
    assert.equal(await page.locator(".ns").count(), 0);
    assert.equal(await page.locator("canvas").count(), 1);
    assert.equal(await page.evaluate(() => !!document.pointerLockElement), false);
    await button("Enter Nightshift").waitFor();
    await tap("Portal map");
    await tap("Games");
    await button("Play Nightshift").waitFor();
    await capture("-shelf");
    await tap("Play Nightshift");
    await button("Deploy").waitFor();
    await tap("Back to Portal Hall");
    await button("Enter Nightshift").waitFor();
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

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ envDir: false, build: { outDir: join(dir, "static") }, logLevel: "error" });
  for (const touch of [false, true]) await play(url, touch);
});
