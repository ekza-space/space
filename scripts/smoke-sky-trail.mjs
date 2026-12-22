// Exercise the built client with a real room observer, isolated browser storage
// and loopback traffic only. No access grants, wallet or owner draft required.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "vite";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const phone = { width: 390, height: 765 };
const desktop = { width: 1152, height: 784 };

async function exercise(browser, url, poses, kind, incoming) {
  const mobile = kind !== "desktop";
  const page = await browser.newPage({
    isMobile: mobile, hasTouch: mobile, viewport: mobile ? phone : desktop,
  });
  const errors = [], writes = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(18_000);
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    return u.origin === url || ["blob:", "data:"].includes(u.protocol) ? route.continue() : route.abort();
  });
  await page.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
    const server = socket.connectToServer();
    socket.onMessage(payload => {
      if (/room program update|sky1-/.test(String(payload))) writes.push("unexpected edit");
      server.send(payload);
    });
  });
  const cdp = kind === "touch" ? await page.context().newCDPSession(page) : null;
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const center = async locator => {
    const { x, y, width, height } = await locator.boundingBox();
    return { id: 1, x: x + width / 2, y: y + height / 2 };
  };
  const button = name => page.getByRole("button", { name, exact: true });
  const tap = name => mobile ? button(name).tap() : button(name).click();
  const saved = () => page.evaluate(() => localStorage.getItem("ekza.trail.v1.1"));
  const ready = () => page.waitForSelector('html[data-ekza-scene="ready"]');
  const grid = page.locator(".trail-grid");
  const gap = "Row 6 column 4, empty";
  const snap = async name => {
    if (!process.env.EKZA_TRAIL_PREVIEW) return;
    await delay(400);
    await page.screenshot({ path: join(process.env.EKZA_TRAIL_PREVIEW, kind + "-" + name + ".png") });
  };
  const checkTools = async () => {
    await grid.waitFor();
    await delay(200);
    const hit = await page.locator(".trail-palette button, .trail-top button, .trail-actions button").evaluateAll(
      buttons => buttons.every(b => {
        const { left, top, width, height } = b.getBoundingClientRect();
        return width >= 44 && height >= 44 && left >= 0 && top >= 0 &&
          left + width <= innerWidth && top + height <= innerHeight &&
          b.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }));
    assert.ok(hit, "inaccessible tool at " + JSON.stringify(page.viewportSize()));
    assert.equal(await page.locator(".trail-palette button").count(), 9);
  };

  try {
    poses.length = 0;
    await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
    await ready();
    await until("social player visible to observer", () => poses.length > 0, 12_000);
    await delay(500);
    await snap("lobby");
    if (kind === "webkit") await page.touchscreen.tap(320, 244); // First-room diorama.
    else await tap("Build a trail");
    await checkTools();
    await snap("editor");
    if (mobile) {
      for (const viewport of [{ width: 812, height: 358 }, { width: 568, height: 320 }, { width: 320, height: 568 }, phone]) {
        await page.setViewportSize(viewport);
        await checkTools();
        if (viewport.width === 812) await snap("landscape");
      }
    }
    await tap("Layout");
    await snap("layouts");
    await tap("Bloom garden");
    await tap("Undo");
    await button(gap).waitFor();
    await tap("Ice");
    const from = await center(button("Row 6 column 1, empty"));
    const to = await center(button("Row 6 column 7, empty"));
    if (cdp) {
      await touch("touchStart", from);
      await touch("touchMove", to);
      await touch("touchEnd");
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 3 });
      await page.mouse.up();
    }
    await page.waitForFunction(() => document.querySelectorAll('[aria-label^="Row 6 "][aria-label*="ice"]').length === 7);
    await tap("Undo");
    await button(gap).waitFor();
    await tap("Redo");
    await tap("Undo");
    await tap("Path");
    await tap(gap);
    await page.getByText("Saved on device").waitFor();
    await tap("Crystal");
    await tap("Row 1 column 1, empty");
    const code = await saved();
    assert.match(code, /^sky1-J/);
    await page.reload({ waitUntil: "domcontentloaded" });
    await ready();
    await page.getByRole("button", { name: /Row 1 column 1, grass crystal/ }).waitFor();
    assert.equal(await saved(), code);
    console.log("PASS", kind, "layout, swipe, grouped undo/redo, decoration and reload");

    await tap("Share or open trail");
    const link = await page.getByLabel("Trail link").inputValue();
    assert.equal(link, url + "/space/1#trail=" + code);
    await snap("share");
    await tap("Close panel");
    await tap("Play");
    await button("Restart trail").waitFor();
    await delay(850);
    await snap("run");
    if (mobile) {
      const stick = await center(page.getByRole("group", { name: "Movement joystick" }));
      const up = { ...stick, y: stick.y - 34 };
      if (cdp) await touch("touchStart", up);
      else {
        await page.mouse.move(up.x, up.y);
        await page.mouse.down();
      }
    } else await page.keyboard.down("w");
    try {
      await page.getByRole("heading", { name: "Trail complete" }).waitFor();
    } finally {
      if (!mobile) await page.keyboard.up("w");
      else if (cdp) await touch("touchEnd");
      else await page.mouse.up();
    }
    assert.match(await page.locator(".trail-win").innerText(), /3 \/ 3/);
    assert.ok(poses.every(p => Math.abs(p[2]) < 2), "private trail poses leaked into space");
    await snap("finish");
    await tap("Run again");
    await tap("Restart trail");
    await page.getByText("0 / 3").waitFor();
    await tap("Back to build");
    await tap("Leave Sky Trail");
    await button("Build a trail").waitFor();
    const count = poses.length;
    await until("social movement resumed", () => poses.length > count);
    await tap("Build a trail");
    await grid.waitFor();
    console.log("PASS", kind, "3D run, win, restart and return to room without publishing poses");

    await tap("Layout");
    await tap("Blank grid");
    const blank = await saved();
    assert.notEqual(blank, code);
    await tap("Share or open trail");
    await page.getByLabel("Friend's trail").fill("invalid");
    await tap("Open");
    await page.getByText("That link or code is invalid.").waitFor();
    await page.getByLabel("Friend's trail").fill(code);
    await tap("Open");
    await page.getByText("Guest trail").waitFor();
    assert.equal(await saved(), blank);
    await tap("Remix");
    await tap("Close panel");
    await page.locator(".trail-remix button").first().click();
    assert.equal(await saved(), blank);

    const sharedLink = incoming ?? link;
    await page.goto(sharedLink, { waitUntil: "domcontentloaded" });
    await ready();
    await page.getByText("Guest trail").waitFor();
    assert.equal(await saved(), blank);
    await snap("preview");
    await tap("Remix");
    await tap("Replace my island");
    assert.equal(await saved(), sharedLink.split("#trail=")[1]);
    await tap("Undo");
    assert.equal(await saved(), blank);
    await tap("Redo");
    await page.reload({ waitUntil: "domcontentloaded" });
    await ready();
    await page.getByText("Saved on device").waitFor();
    assert.equal(await saved(), sharedLink.split("#trail=")[1]);
    assert.equal(await page.locator("canvas").count(), 1);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log("PASS", kind, "read-only sharing, code, remix, undo and reload without owner writes");
    return link;
  } catch (error) {
    console.error(kind, (await page.locator("body").innerText()).slice(0, 450), errors);
    await snap("failed");
    throw error;
  } finally {
    await page.close();
  }
}

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  const observer = io(url, { transports: ["websocket"], extraHeaders: { Origin: url } });
  const poses = [];
  try {
    observer.on("connect", () => {
      observer.emit("set user data", { nickname: "Observer", avatar: "" });
      observer.emit("join-space", "1");
    });
    observer.on("move", e => poses.push(e.position));
    let link;
    const chrome = await chromium.launch({
      args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"],
    });
    try {
      link = await exercise(chrome, url, poses, "desktop");
      await exercise(chrome, url, poses, "touch", link);
    } finally { await chrome.close(); }
    const safari = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
    try {
      await exercise(safari, url, poses, "webkit", link);
    } finally { await safari.close(); }
  } finally { observer.disconnect(); }
});
