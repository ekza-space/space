// Real WebGL physics and network poses, without instrumenting the game.
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import bs58 from "bs58";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "vite";
import { io } from "socket.io-client";
import { STARTER_COURSE } from "../src/features/world-builder/starterCourse.ts";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
async function play(browser, url, poses, mobile, moveStart) {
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
    else {
      await page.keyboard.down("a");
      await until("left edge of the step", () => last()[0] < -1.3);
      await page.keyboard.press("Space", { delay: 110 });
      await until("crossing the gap", () => last()[0] < -7);
      await page.keyboard.up("a");
      await until("landing on the gold platform", () => Math.abs(last()[1] - 3.55) < 0.12);
      await delay(450);
      assert.ok(last()[0] < -5 && last()[0] > -11 && Math.abs(last()[1] - 3.55) < 0.12);
      console.log("PASS gold finish", last());
      await restart.click();
    }
    await until("return to start", atStart);
    if (!mobile) {
      await page.keyboard.down("s");
      await until("falling off the floor", () => last()[1] < -4, 15_000);
      await page.keyboard.up("s");
      await until("automatic respawn", atStart);
    }
    const respawn = last();
    if (moveStart) {
      await moveStart();
      // Moving a platform must update both the mesh and its collider, but
      // leave the player in place until they explicitly request the new start.
      await until("fall onto the ground at the old start", () =>
        Math.hypot(last()[0] - 8, last()[1] + 0.5, last()[2] + 4) < 0.15);
      await restart.tap();
      const atNewStart = () => Math.hypot(last()[0] - 20, last()[1] - 5.75, last()[2] + 4) < 0.15;
      await until("landing on the edited platform", atNewStart);
      await delay(500);
      assert.ok(atNewStart(), "edited collider must hold the player");
      console.log("PASS live movement of the start platform", last());
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ mobile, landing, respawn, samples: poses.length }));
  } catch (error) {
    console.error(errors, poses.slice(-6), poses.length, Math.max(...poses.map(p => p[1])));
    throw error;
  } finally {
    await context.close();
  }
}

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const pubkey = bs58.encode(Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url"));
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
  let editable = false;
  let saved;
  try {
    observer.on("auth nonce", ({ message }) => {
      assert.match(message, /^ekza-space:auth:[1-9A-HJ-NP-Za-km-z]{24,33}$/);
      observer.emit("auth", { pubkey, signature: bs58.encode(sign(null, Buffer.from(message), privateKey)) });
    });
    observer.on("room access", access => { editable = access.canEdit; });
    observer.on("room program state", payload => { saved = payload; });
    observer.on("connect", () => {
      observer.emit("set user data", { nickname: "Observer", avatar: "" });
      observer.emit("join-space", "2");
    });
    observer.on("move", event => poses.push(event.position));
    browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
    await play(browser, url, poses, false);
    await play(browser, url, poses, true, async () => {
      assert.ok(editable);
      assert.equal(saved.serverRevision, 1);
      const next = structuredClone(saved.state);
      next.objects.find(o => o.physics === "spawn").position = [20, 4, -4];
      observer.emit("room program update", { state: next, roomId: "2", writerVersion: 3, serverRevision: 1 });
      await until("server acknowledgement of changed start", () => saved.serverRevision === 2);
    });
  } finally {
    observer.disconnect();
    await browser?.close();
  }
}, { moderators: [pubkey] });
