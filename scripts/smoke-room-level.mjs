// Real WebGL physics and network poses, without instrumenting the game.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "vite";
import { io } from "socket.io-client";
import { STARTER_COURSE } from "../src/features/world-builder/starterCourse.ts";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
async function play(browser, url, poses, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 810 } : { width: 900, height: 750 },
    isMobile: mobile, hasTouch: mobile,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.stack || e.message));
  page.setDefaultTimeout(10_000);
  await context.route("**/*", route => {
    const request = new URL(route.request().url());
    if (request.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    return request.origin === url || ["blob:", "data:"].includes(request.protocol)
      ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin === url.replace("http:", "ws:")) socket.connectToServer();
    else socket.close();
  });
  const last = () => poses.at(-1);
  const atStart = () => last() && Math.hypot(last()[0] - 8, last()[1] - 1.75, last()[2] + 4) < 0.15;
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const center = async (name, role = "button") => {
    const { x, y, width, height } = await page.getByRole(role, { name, exact: true }).boundingBox();
    return { x: x + width / 2, y: y + height / 2 };
  };
  try {
    poses.length = 0;
    const path = mobile ? "/s/2?ticket=discard-me#private" : "/space/2?stats=1&grass=0&stars=0";
    await page.goto(url + path, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('html[data-ekza-room="2"][data-ekza-scene="ready"]', { timeout: 25_000 });
    if (mobile) assert.equal(page.url(), url + "/space/2", "invitation parameters must not survive");
    const restart = page.getByRole("button", { name: "Return to start" });
    await restart.waitFor();
    await until("landing on the starting platform", atStart);
    await delay(350);
    assert.ok(atStart());
    let walk;
    if (mobile) {
      const pad = await center("Movement joystick", "group");
      walk = { id: 1, x: pad.x, y: pad.y - 34 };
      await touch("touchStart", walk);
    } else await page.keyboard.down("w");
    await until("walking through decor to the step", () => last()[2] < -7.1);
    await delay(350);
    assert.ok(last()[2] > -7.8 && Math.abs(last()[1] - 1.75) < 0.15, "step must block walking");
    if (mobile) await touch("touchStart", walk, { id: 2, ...await center("Jump") });
    else await page.keyboard.press("Space", { delay: 110 });
    await until("jumping", () => last()[1] > 3.1);
    await until("landing at the rotated wall", () => last()[2] < -10.95 && Math.abs(last()[1] - 2.65) < 0.15);
    await delay(250);
    assert.ok(last()[2] > -11.5 && Math.abs(last()[1] - 2.65) < 0.15, "wall must block forward motion");
    if (mobile) await touch("touchEnd");
    else await page.keyboard.up("w");
    const landing = last();
    if (mobile) await restart.tap();
    else await restart.click();
    await until("return to start", atStart);
    if (!mobile) {
      await page.keyboard.down("s");
      await until("falling off the floor", () => last()[1] < -4, 15_000);
      await page.keyboard.up("s");
      await until("automatic respawn", atStart);
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ mobile, landing, respawn: last(), samples: poses.length }));
  } catch (error) {
    console.error(errors, poses.slice(-6), poses.length, Math.max(...poses.map(p => p[1])));
    throw error;
  } finally {
    await context.close();
  }
}

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  await mkdir(join(dir, "data/rooms"), { recursive: true });
  const state = structuredClone(STARTER_COURSE.state);
  state.objects.push({
    id: "decor", kind: "cube", label: "Decor", color: "#fedcba",
    position: [7, 2, -6], rotation: [0, 0, 0], scale: [7, 5, 0.2],
  });
  await writeFile(join(dir, "data/rooms/2.json"), JSON.stringify({ revision: 1, state: { ...state, updatedAt: 1 } }));
  const observer = io(url, { transports: ["websocket"], extraHeaders: { Origin: url } });
  const poses = [];
  let browser;
  try {
    observer.on("connect", () => {
      observer.emit("set user data", { nickname: "Observer", avatar: "" });
      observer.emit("join-space", "2");
    });
    observer.on("move", event => poses.push(event.position));
    browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
    await play(browser, url, poses, false);
    await play(browser, url, poses, true);
  } finally {
    observer.disconnect();
    await browser?.close();
  }
});
