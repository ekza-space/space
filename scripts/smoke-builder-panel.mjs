// A throwaway moderator on a local Rust server. Use the production UI, with
// only a test wallet installed in the isolated Chromium context.
import assert from "node:assert/strict";
import { sign } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import bs58 from "bs58";
import { testWallet } from "./testing/room-editor.mjs";
import { withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const wallet = testWallet();
const model = "https://assets.example.test/platform.glb";

async function checkModel(page, count) {
  await page.waitForFunction(({ model, count }) => {
    const objects = JSON.parse(localStorage.getItem("ekza.roomProgram.v1.1"))?.objects;
    return objects?.length === count && objects.every(item => item.modelDataUrl === model)
      && document.body.innerText.includes("models " + count + " · model errors 0");
  }, { model, count });
}

async function editModel(browser, page, url, routeRequest, writes, errors) {
  const viewer = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  viewer.setDefaultTimeout(35_000);
  viewer.on("pageerror", e => errors.push(e.message));
  await viewer.route("**/*", routeRequest);
  await viewer.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
    socket.connectToServer();
  });
  const requests = [];
  viewer.on("request", request => { if (request.url() === model) requests.push(request.url()); });
  const panel = page.locator("aside");
  const click = name => panel.getByRole("button", { name, exact: true }).click();
  const saved = count => panel.getByText("Saved on server · " + count + " objects").waitFor();
  try {
    await viewer.goto(url + "/space/1?stats=1", { waitUntil: "domcontentloaded" });
    await viewer.bringToFront();
    await viewer.waitForSelector('html[data-ekza-scene="ready"]');
    await viewer.getByRole("button", { name: "Open menu" }).click();
    await viewer.getByText("Online", { exact: true }).waitFor();
    assert.equal(await viewer.getByRole("button", { name: "Room Builder" }).count(), 0);
    await panel.getByLabel("Add a 3D model by link").fill(model);
    await click("Add");
    await saved(1);
    await checkModel(viewer, 1);
    await click("Duplicate");
    await saved(2);
    await checkModel(viewer, 2);
    assert.deepEqual(requests, [model], "placements must share the model");
    await click("Delete");
    await saved(1);
    await checkModel(viewer, 1);
    await viewer.evaluate(() => localStorage.clear());
    await viewer.reload({ waitUntil: "domcontentloaded" });
    await checkModel(viewer, 1);
    assert.deepEqual(requests, [model, model]);
    assert.equal(writes.length, 3);
    await click("Close");
  } catch (error) {
    console.error("Observer", (await viewer.locator("body").innerText()).slice(0, 650), requests);
    throw error;
  } finally {
    await viewer.close();
  }
}

async function exercise(browser, url, mobile, scenario) {
  const held = Promise.withResolvers();
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 810 } : { width: 1200, height: 800 },
    isMobile: mobile, hasTouch: mobile,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const errors = [];
  const chunks = [];
  const writes = [];
  page.on("pageerror", e => errors.push(e.message));
  const routeRequest = async route => {
    const target = new URL(route.request().url());
    if (target.href === model) return route.fulfill({
      path: "public/models/platform.glb", contentType: "model/gltf-binary",
      headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" },
    });
    if (target.origin !== url && !["blob:", "data:"].includes(target.protocol)) return route.abort();
    if (target.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    if (/^\/assets\/RoomDesignerPanel-.*\.js$/.test(target.pathname)) {
      chunks.push(target.pathname);
      if (scenario === "cancel") await held.promise;
      if (scenario === "404") return route.fulfill({ status: 404, body: "" });
    }
    return route.continue();
  };
  await context.route("**/*", routeRequest);
  await context.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
    const server = socket.connectToServer();
    socket.onMessage(data => {
      if (typeof data === "string" && data.startsWith('42["room program update"')) writes.push(data);
      server.send(data);
    });
  });
  let signatures = 0;
  await page.exposeFunction("signNonce", data => {
    signatures++;
    const message = Buffer.from(data);
    assert.match(message.toString(), /^ekza-space:auth:[1-9A-HJ-NP-Za-km-z]{24,33}$/);
    return [...sign(null, message, wallet.privateKey)];
  });
  await page.addInitScript(bytes => {
    localStorage.setItem("walletName", JSON.stringify("Phantom"));
    window.isPhantomInstalled = true;
    window.phantom = { solana: {
      isPhantom: true, isConnected: false, on() {}, off() {}, disconnect() {},
      connectCalls: 0,
      async connect() {
        this.connectCalls++;
        this.isConnected = true;
      },
      publicKey: { toBytes: () => Uint8Array.from(bytes) },
      signMessage: async message => ({ signature: Uint8Array.from(await window.signNonce([...message])) }),
    } };
  }, [...bs58.decode(wallet.address)]);
  const button = name => page.getByRole("button", { name, exact: true });
  const open = button("Room Builder");
  const showTools = async () => {
    if (!(await open.isVisible())) await button("Open menu").click();
    await open.waitFor();
  };
  try {
    await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
    const ready = 'html[data-ekza-room="1"][data-ekza-scene="ready"]';
    await page.waitForSelector(ready, { timeout: 25_000 });
    await button("Open menu").click();
    await page.getByText("Online", { exact: true }).waitFor();
    const connect = button("Connect");
    await connect.waitFor();
    const connections = () => page.evaluate(() => window.phantom.solana.connectCalls);
    assert.equal(await connections(), 0, "remembering Phantom must not start a connection");
    assert.equal(signatures, 0, "joining a room must not request a signature");
    assert.equal(await open.count(), 0);
    await connect.click();
    await open.waitFor();
    assert.equal(await connections(), 1);
    assert.ok(signatures > 0, "manual connection should authenticate the moderator");
    assert.deepEqual(chunks, [], "the panel loaded before the player opened it");
    const canvas = await page.locator("canvas[data-engine]").first().elementHandle();
    await open.click();
    if (scenario === "model") {
      await editModel(browser, page, url, routeRequest, writes, errors);
    } else if (scenario === "cancel") {
      const loaded = page.waitForResponse(response => response.url().includes("/assets/RoomDesignerPanel-"));
      await page.getByText("Loading Room Builder…", { exact: true }).waitFor();
      if (mobile) assert.equal(await button("Jump").count(), 0);
      await button("Back to world").click();
      held.resolve();
      await (await loaded).finished();
      await showTools();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator("aside").getByText("Room Builder").count(), 0);
      await open.click();
      await page.locator("aside").getByRole("button", { name: "Close", exact: true }).click();
    } else if (scenario === "404") {
      await page.getByText("Room Builder is unavailable").waitFor();
      await button("Back to world").click();
    } else {
      const close = page.locator("aside").getByRole("button", { name: "Close", exact: true });
      await close.click();
      await showTools();
      await open.click();
      await close.click();
    }
    if (scenario === "model") await open.waitFor();
    else await button("Portal map").waitFor();
    if (mobile) await button("Jump").waitFor();
    await page.waitForSelector(ready);
    assert.ok(await canvas.evaluate(element => element.isConnected));
    assert.equal(chunks.length, 1);
    if (scenario !== "model") assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log("PASS builder", mobile ? "mobile" : "desktop", scenario);
  } catch (error) {
    console.error((await page.locator("body").innerText()).slice(0, 450), errors);
    throw error;
  } finally {
    held.resolve();
    await context.close();
  }
}

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  // The editor and observer render concurrently. Use hardware on macOS so
  // the two tabs don't stall behind a single software renderer.
  const args = process.platform === "darwin"
    ? ["--use-gl=angle", "--use-angle=metal"]
    : ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"];
  const browser = await chromium.launch({ args });
  try {
    for (const mobile of [false, true]) {
      for (const scenario of ["reopen", "404", "cancel"]) await exercise(browser, url, mobile, scenario);
    }
    await exercise(browser, url, false, "model");
  } finally {
    await browser.close();
  }
}, { moderators: [wallet.address] });
