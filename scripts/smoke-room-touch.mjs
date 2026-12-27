// Drive the production 3D scene with simultaneous Chromium touch contacts.
// A second socket measures server-broadcast poses, without instrumenting React.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { withTestAccount } from "./testing/space-account.mjs";
import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "vite";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");

// The normal Playwright context forces document.visibilityState to visible.
// Use an isolated profile under the disposable test directory, with focus
// emulation disabled so Chromium can background and freeze the actual page.
async function withBrowser(dir, run) {
  const profile = join(dir, "chromium");
  const chrome = spawn(chromium.executablePath(), [
    "--headless", "--disable-background-networking", "--no-first-run", "--no-default-browser-check",
    "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader",
    "--user-data-dir=" + profile, "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
    "about:blank",
  ], { stdio: "ignore" });
  const exited = once(chrome, "exit");
  let browser;
  try {
    let port;
    for (let i = 0; !port && i < 100 && chrome.exitCode === null; i++) {
      await delay(100);
      const config = await readFile(join(profile, "DevToolsActivePort"), "utf8")
        .catch(e => { if (e.code === "ENOENT") return ""; throw e; });
      port = Number(config.split("\n")[0]);
    }
    assert.ok(port, "Chromium did not start");
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, { noDefaults: true });
    await run(browser.contexts()[0]);
  } finally {
    await browser?.close().catch(() => {});
    chrome.kill("SIGTERM");
    const timer = setTimeout(() => chrome.kill("SIGKILL"), 3000);
    await exited;
    clearTimeout(timer);
  }
}

async function exercise(context, url, poses, peers, appearances) {
  const other = context.pages()[0];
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
  const rotate = (landscape, width = landscape ? 810 : 390, height = landscape ? 390 : 810) => cdp.send("Emulation.setDeviceMetricsOverride", {
    mobile: true, deviceScaleFactor: 1,
    width, height,
    screenOrientation: landscape ? { angle: 90, type: "landscapePrimary" } : { angle: 0, type: "portraitPrimary" },
  });
  await rotate(false);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const button = name => page.getByRole("button", { name, exact: true });
  const center = async locator => {
    const { x, y, width, height } = await locator.boundingBox();
    return { id: 2, x: x + width / 2, y: y + height / 2 };
  };
  const tap = async locator => {
    await touch("touchStart", await center(locator));
    await touch("touchEnd");
  };
  const last = () => poses.at(-1);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  await page.goto(url + "/space/2?stats=1&grass=0&stars=0", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('html[data-ekza-scene="ready"]', { timeout: 25_000 });
  await until("Orbit visible to other players on first join", () => appearances.at(-1) === "/avatars/defaults/orbit.glb");
  await until("player on the ground", () => last()?.[1] < 0.4);
  await delay(450);
  const initial = last();
  const stick = page.getByRole("group", { name: "Movement joystick" });
  const checkLayout = async (width, height) => {
    const landscape = width > height;
    const room = await page.locator(".mobile-room-status").boundingBox();
    const picker = await button("Avatars").boundingBox();
    assert.ok(room.x + room.width <= picker.x, "avatar picker obscures the room");
    const [pad, chat, jump] = await Promise.all([stick, button("Chat"), button("Jump")].map(async locator => {
      const { x, y, width: w, height: h } = await locator.boundingBox();
      assert.ok(w >= 44 && h >= 44 && x >= 0 && y >= 0 && x + w <= width && y + h <= height,
        "touch target outside the phone viewport");
      assert.ok(await locator.evaluate(node => {
        const { left, top, width, height } = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }), "another panel covers a gameplay control");
      return { x, y, right: x + w, bottom: y + h, cx: x + w / 2, cy: y + h / 2 };
    }));
    if (landscape) {
      assert.ok(room.y + room.height <= pad.y, "room details overlap the stick");
      assert.ok(pad.cx < width / 3 && jump.cx > 2 * width / 3);
      assert.ok(chat.bottom < jump.y && chat.cx === jump.cx);
    } else {
      assert.ok(Math.abs(pad.cx - width / 2) < 1, "portrait stick must be centered");
      assert.ok(chat.right < pad.x && jump.x > pad.right);
      assert.ok(chat.cy === pad.cy && jump.cy === pad.cy, "buttons must flank the stick");
    }
  };
  await checkLayout(390, 810);
  const pad = await center(stick);
  const stats = page.locator("pre").filter({ hasText: "VRM buffers" });
  await stats.waitFor();
  const bounds = await stats.boundingBox();
  assert.ok(bounds.y > 150 && bounds.y + bounds.height < (await stick.boundingBox()).y,
    "stats panel overlaps navigation or mobile controls");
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

  const input = page.getByPlaceholder("Type a message...");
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
  await input.waitFor();
  await stationary();
  assert.equal(await input.evaluate(node => node === document.activeElement), false);
  await button("Jump").waitFor();
  await start();
  await touch("touchEnd");
  await stationary();
  await tap(input);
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
  await tap(button("Send"));
  await page.getByText(/: Touch test$/).first().waitFor();
  assert.equal(await input.inputValue(), "");
  await keyboard(null, null);
  assert.equal(await input.evaluate(node => node === document.activeElement), false);
  const sender = page.locator(".world-chat article .player-link").first();
  const card = page.getByRole("dialog", { name: await sender.innerText(), exact: true });
  await tap(sender);
  await card.getByText(/Sign in to Ekza Hub to set up your profile/).waitFor();
  assert.equal(await card.getByRole("button", { name: "Edit profile" }).count(), 0);
  await tap(card.getByRole("button", { name: "Close" }));
  await card.waitFor({ state: "hidden" });
  await tap(button("Close"));
  await button("Jump").waitFor();
  await stationary();
  console.log("PASS chat while walking, keyboard focus and no stuck controls");

  const beforeTurn = last();
  await start();
  const heading = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const straight = heading(beforeTurn, last());
  // Reverse on the stick while the camera finger stays still. Walking back
  // towards spawn also keeps the test on the finite floor on slow devices.
  const look = { id: 2, x: 304, y: 430 };
  await touch("touchStart", walk, look);
  const reverse = { ...walk, y: pad.y + 34 };
  await touch("touchMove", reverse, look);
  await delay(350);
  const held = last();
  await until("walking while holding the view", () => distance(held, last()) > 0.7);
  const backward = heading(held, last());
  assert.ok(Math.cos(backward - straight) < -0.995, "reversing the stick rotated the camera");
  console.log("PASS stick motion stays independent of a stationary camera touch");
  for (let i = 1; i <= 6; i++) {
    await touch("touchMove", { ...reverse, y: pad.y + (i % 2 ? 60 : 34) }, { ...look, x: look.x - 30 * i });
  }
  await delay(200);
  const turned = last();
  await until("walking after orbit", () => distance(turned, last()) > 0.7);
  await touch("touchCancel");
  const angle = heading(turned, last()) - backward;
  assert.ok(Math.cos(angle) < 0.95, "swiping while walking should rotate the camera");
  await stationary();
  console.log("PASS simultaneous camera orbit, movement and touch cancellation");
  await start();
  await rotate(true);
  await stationary();
  await touch("touchEnd");
  await checkLayout(810, 390);
  const sideways = await center(stick);
  const before = last();
  await touch("touchStart", { ...sideways, x: sideways.x + 34 });
  await until("landscape walking", () => distance(before, last()) > 0.5);
  await touch("touchEnd");
  await stationary();
  // Include the short landscape web view above the native room toolbar.
  for (const [width, height] of [[667, 276], [320, 504], [430, 810]]) {
    await rotate(width > height, width, height);
    await checkLayout(width, height);
  }
  await rotate(false);
  await button("Jump").waitFor();
  await checkLayout(390, 810);
  console.log("PASS portrait and landscape controls, rotation during movement and walking after rotation");

  await page.evaluate(() => {
    window.lifecycle = [];
    for (const event of ["freeze", "resume"]) {
      document.addEventListener(event, () => window.lifecycle.push(event));
    }
    document.addEventListener("visibilitychange", () => window.lifecycle.push(document.visibilityState));
  });
  await start();
  for (let i = 0; i < 10; i++) {
    await other.bringToFront();
    await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
    await delay(150);
    await cdp.send("Page.setWebLifecycleState", { state: "active" });
    await page.bringToFront();
    await page.waitForFunction(() => !document.hidden);
    if (i === 0) {
      await stationary();
      await touch("touchEnd");
    }
    await page.waitForSelector('html[data-ekza-room="2"][data-ekza-scene="ready"]');
    await page.getByText("Online", { exact: true }).first().waitFor();
    assert.equal(peers.size, 1);
  }
  const events = await page.evaluate(() => window.lifecycle);
  assert.deepEqual(events, Array(10).fill(["hidden", "freeze", "resume", "visible"]).flat());
  await start();
  await touch("touchEnd");
  await stationary();
  console.log("PASS 10 background and resume cycles in room 2, movement recovered");
  const canvas = await page.locator("canvas[data-engine]").first().elementHandle();
  const visit = async id => {
    await page.evaluate(room => {
      history.pushState({}, "", "/space/" + room + "?stats=1&grass=0&stars=0");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, id);
    await page.waitForSelector('html[data-ekza-room="' + id + '"][data-ekza-scene="ready"]');
    await page.getByText("Online", { exact: true }).first().waitFor();
    assert.ok(await canvas.evaluate(element => element.isConnected), "lost the world canvas");
    await until("observer roster", () => peers.size === (id === "2" ? 1 : 0));
    await button("Jump").waitFor();
  };
  await tap(button("Chat"));
  await input.fill("Only for room two");
  await visit("1");
  await tap(button("Chat"));
  await input.waitFor();
  assert.equal(await input.inputValue(), "");
  await page.getByText("No messages yet.").waitFor();
  await tap(button("Close"));
  const game = button("Play · Withdrawn");
  await game.waitFor();
  await tap(game);
  await page.waitForSelector('[data-experience-status="error"]');
  await page.getByText("This release has been revoked.", { exact: true }).waitFor();
  await button("Jump").waitFor({ state: "hidden" });
  const beforeReturn = poses.length;
  await visit("2");
  assert.equal(await page.locator("[data-experience-status]").count(), 0);
  await until("fresh spawn", () => poses.length > beforeReturn && distance(last(), initial) < 0.1 && last()[1] < 0.4);
  await start();
  await touch("touchEnd");
  await stationary();
  console.log("PASS shared canvas, separate chat, withdrawn game cleanup and fresh physics after return");
  // Switch away from the fallback before choosing a local file. The other
  // player must see a real change, not the same cached default as at spawn.
  await button("Avatars").click();
  await button("Built-in").click();
  const dialog = page.getByRole("dialog", { name: "Choose your avatar" });
  await dialog.getByRole("button", { name: /Astronaut/ }).click();
  await button("Wear avatar").click();
  await until("bundled avatar on observer", () => appearances.at(-1) === "/avatars/defaults/astronaut.glb");
  await button("Avatars").click();
  await button("Import").click();
  assert.equal(await dialog.locator("input[type=file]").count(), 0);
  await button("Sign in with email").click();
  await dialog.getByRole("link", { name: /Open Ekza Hub/ }).waitFor();
  await dialog.locator('input[type=file]').setInputFiles({
    name: "local.vrm", mimeType: "model/gltf-binary", buffer: await readFile("public/avatars/defaults/robert.glb"),
  });
  await dialog.getByText(/this device\/session only/).waitFor();
  await until("network fallback for private avatar", () => appearances.at(-1) === "/avatars/defaults/orbit.glb");
  assert.ok(appearances.every(url => !/^(blob|data):/i.test(url)));
  assert.equal(peers.size, 1);
  console.log("PASS observer sees bundled fallback for local file, no object URL");
  assert.deepEqual(errors, []);
}

await withTestAccount(registryPort => withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  await mkdir(join(dir, "data/rooms"), { recursive: true });
  await writeFile(join(dir, "data/rooms/2.json"), JSON.stringify({
    revision: 1, state: { version: 2, environmentId: "studio-grid", objects: [], updatedAt: 1 },
  }));
  const releaseId = "f".repeat(64);
  await writeFile(join(dir, "static/experiences/catalog.json"), JSON.stringify({
    version: 1, entries: [], revokedReleaseIds: [releaseId],
  }));
  await writeFile(join(dir, "data/rooms/1.json"), JSON.stringify({
    revision: 1, state: { version: 2, environmentId: "studio-grid", updatedAt: 1, objects: [{
      id: "withdrawn", kind: "experience", label: "Withdrawn", color: "#abcdef", releaseId,
      position: [3, 1, -2.8], rotation: [0, 0, 0], scale: [1, 1, 1],
    }] },
  }));
  const observer = io(url, { transports: ["websocket"], extraHeaders: { Origin: url } });
  const poses = [];
  const peers = new Set();
  const appearances = [];
  try {
    observer.on("connect", () => {
      observer.emit("set user data", { nickname: "Observer", avatar: "" });
      observer.emit("join-space", "2");
    });
    observer.on("new user", ({ id, userData }) => {
      if (id === observer.id) return;
      peers.add(id);
      appearances.push(userData.avatar);
    });
    observer.on("delete", id => peers.delete(id));
    observer.on("move", e => poses.push(e.position));
    await withBrowser(dir, context => exercise(context, url, poses, peers, appearances));
  } catch (e) {
    console.error("Last positions", poses.slice(-4));
    throw e;
  } finally {
    observer.disconnect();
  }
}, { registryPort }));
