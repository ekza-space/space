// Verify that a failed avatar never takes down the level, including when
// the built-in fallback also fails. Only loopback hosts and temporary data.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { io } from "socket.io-client";
import { STARTER_COURSE } from "../src/features/world-builder/starterCourse.ts";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const guestRooms = "1@1";
await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  process.env.VITE_SPACE_GUEST_ROOMS = guestRooms;
  await build({ mode: "guest", build: { outDir: join(dir, "static") }, logLevel: "error" });
  await mkdir(join(dir, "data/rooms"), { recursive: true });
  await writeFile(join(dir, "data/rooms/1.json"), JSON.stringify({
    revision: 1, state: { ...STARTER_COURSE.state, updatedAt: 1 },
  }));
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  const observer = io(url, { path: "/guest/socket.io", transports: ["websocket"], extraHeaders: { Origin: url } });
  try {
    let pose;
    observer.on("move", event => { pose = event.position; });
    observer.emit("join-space", "1");
    const page = await browser.newPage({ viewport: { width: 390, height: 810 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(12_000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const refused = new Set();
    let offline = true;
    await page.routeWebSocket("**/*", socket => {
      if (offline || !socket.url().startsWith(url.replace("http:", "ws:") + "/guest/socket.io/")) return socket.close();
      socket.connectToServer();
    });
    await page.route("**/*", route => {
      const { origin, protocol, pathname } = new URL(route.request().url());
      if (origin !== url && !["blob:", "data:"].includes(protocol)) return route.abort();
      if (offline && pathname.startsWith("/guest/socket.io")) return route.abort();
      if (["/avatars/defaults/witch.glb", "/avatars/defaults/astronaut.glb"].includes(pathname)) {
        refused.add(pathname);
        return route.fulfill({ status: 404, body: "model unavailable" });
      }
      return route.continue();
    });
    await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
    await page.waitForSelector('html[data-ekza-scene="error"]');
    await page.getByText("Offline", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => performance.getEntriesByName("ekza:playable").length), 0);
    offline = false;
    await page.getByRole("button", { name: "Reconnect" }).tap();
    const ready = 'html[data-ekza-room="1"][data-ekza-scene="ready"]';
    await page.waitForSelector(ready);
    await page.getByText("Online", { exact: true }).waitFor();
    await until("start platform", () => pose && Math.abs(pose[1] - 1.75) < 0.15);
    console.log("PASS unavailable server, retry and real start platform");

    const choose = page.getByLabel("Choose avatar");
    await choose.selectOption("astronaut");
    await until("both model failures", () => refused.size === 2);
    await page.getByText("Using a backup avatar").waitFor();
    await page.waitForSelector(ready);
    assert.equal(await page.evaluate(() => performance.getEntriesByName("ekza:avatar").length), 0);
    if (process.env.GUEST_SCREENSHOT) await page.screenshot({ path: process.env.GUEST_SCREENSHOT });
    await page.getByRole("button", { name: "Jump", exact: true }).tap();
    await until("jump with fallback", () => pose[1] > 2.6);
    await choose.selectOption("chad");
    await page.waitForFunction(() => performance.getEntriesByName("ekza:avatar").length === 1);
    assert.equal(await page.getByText("Using a backup avatar").count(), 0);
    await page.waitForSelector(ready);
    assert.deepEqual(errors, []);
    console.log("PASS two missing models, jump with backup avatar and switch to working model");
  } finally {
    observer.disconnect();
    await browser.close();
  }
}, { guestRooms });
