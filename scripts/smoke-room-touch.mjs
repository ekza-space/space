// Drive the production 3D scene with simultaneous Chromium touch contacts.
// A second socket measures server-broadcast poses, without instrumenting React.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "vite";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");

async function exercise(context, url, poses) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.stack || e.message));
  page.setDefaultTimeout(10_000);
  await context.route("**/*", route => {
    const request = new URL(route.request().url());
    // The local server's SPA fallback returns index.html for Vercel-only assets.
    if (request.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    return request.origin === url || ["blob:", "data:"].includes(request.protocol)
      ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin === url.replace("http:", "ws:")) socket.connectToServer();
    else socket.close();
  });
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const button = name => page.getByRole("button", { name, exact: true });
  const center = async locator => {
    const { x, y, width, height } = await locator.boundingBox();
    return { id: 2, x: x + width / 2, y: y + height / 2 };
  };
  const last = () => poses.at(-1);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  await page.goto(url + "/space/1?stats=1&grass=0&stars=0", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('html[data-ekza-scene="ready"]', { timeout: 25_000 });
  await until("player on the ground", () => last()?.[1] < 0.4);
  await delay(450);
  const initial = last();
  const stick = page.getByRole("group", { name: "Movement joystick" });
  const pad = await center(stick);
  const walk = { id: 1, x: pad.x, y: pad.y - 34 };
  const start = async () => {
    const before = last();
    await touch("touchStart", walk);
    await until("walking", () => distance(before, last()) > 0.5);
  };
  const stationary = async () => {
    await delay(450);
    const position = last();
    await delay(550);
    assert.ok(distance(position, last()) < 0.1, "movement continued after release");
  };

  await start();
  const jump = await center(button("Jump"));
  const from = poses.length;
  await touch("touchStart", walk, jump);
  await touch("touchEnd");
  await until("jump with joystick held", () => poses.slice(from).some(p => p[1] > initial[1] + 0.5));
  await until("landing", () => last()[1] < initial[1] + 0.1);
  await stationary();
  console.log("PASS simultaneous movement and jump, landing, stopped after release");

  await start();
  await touch("touchStart", walk, await center(button("Chat")));
  await touch("touchEnd");
  const input = page.getByPlaceholder("Type a message...");
  await input.waitFor();
  await stationary();
  assert.equal(await input.evaluate(node => node === document.activeElement), true);
  // Emulate a virtual keyboard shrinking and panning only the visual
  // viewport. The layout viewport and the canvas stay phone-sized.
  const keyboard = (height, offsetTop) => page.evaluate(([height, offsetTop]) => {
    const viewport = window.visualViewport;
    for (const [key, value] of Object.entries({ height, offsetTop })) {
      if (value === null) delete viewport[key];
      else Object.defineProperty(viewport, key, { value, configurable: true });
    }
    viewport.dispatchEvent(new Event("resize"));
    viewport.dispatchEvent(new Event("scroll"));
  }, [height, offsetTop]);
  await input.fill("Touch test");
  for (const offset of [0, 105]) {
    await keyboard(315, offset);
    for (const control of [button("Close"), input, button("Send")]) {
      const { x, y, width, height } = await control.boundingBox();
      assert.ok(x >= 0 && x + width <= 390 && y >= offset && y + height <= offset + 315,
        "chat control outside the visible area " + JSON.stringify({ x, y, width, height, offset }));
    }
  }
  await button("Send").tap();
  await page.getByText(/: Touch test$/).first().waitFor();
  assert.equal(await input.inputValue(), "");
  await keyboard(null, null);
  await button("Close").tap();
  await button("Jump").waitFor();
  await stationary();
  console.log("PASS chat while walking, keyboard focus and no stuck controls");

  const beforeTurn = last();
  await start();
  const heading = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const straight = heading(beforeTurn, last());
  await touch("touchStart", walk, { id: 2, x: 270, y: 430 });
  for (let x = 250; x >= 110; x -= 20) {
    await touch("touchMove", walk, { id: 2, x, y: 430 });
  }
  await delay(200);
  const turned = last();
  await until("walking after orbit", () => distance(turned, last()) > 0.7);
  await touch("touchCancel");
  const angle = heading(turned, last()) - straight;
  assert.ok(Math.cos(angle) < 0.95, "swiping while walking should rotate the camera");
  await stationary();
  console.log("PASS simultaneous camera orbit, movement and touch cancellation");
  assert.deepEqual(errors, []);
}

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  await mkdir(join(dir, "data/rooms"), { recursive: true });
  await writeFile(join(dir, "data/rooms/1.json"), JSON.stringify({
    revision: 1, state: { version: 2, environmentId: "studio-grid", objects: [], updatedAt: 1 },
  }));
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  const observer = io(url, { transports: ["websocket"], extraHeaders: { Origin: url } });
  const poses = [];
  try {
    observer.on("connect", () => {
      observer.emit("set user data", { nickname: "Observer", avatar: "" });
      observer.emit("join-space", "1");
    });
    observer.on("move", e => poses.push(e.position));
    const context = await browser.newContext({
      viewport: { width: 390, height: 810 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    });
    await exercise(context, url, poses);
  } catch (e) {
    console.error("Last positions", poses.slice(-4));
    throw e;
  } finally {
    observer.disconnect();
    await browser.close();
  }
});
