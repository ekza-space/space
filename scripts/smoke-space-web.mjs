// Run from core. Uses an existing Playwright/Chromium installation outside the
// production dependency graph. The browser may only reach our preview origin.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, preview } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright-core");

async function exercise(context, origin) {
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (error) => errors.push(error.message));
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin || ["blob:", "data:"].includes(url.protocol)
      ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", (socket) => socket.close());
  await page.addInitScript(() => {
    const shape = {
      kind: "model", label: "Shape", color: "#abcdef",
      scale: [1, 1, 1], rotation: [0, 0, 0], position: [0, 0, 0],
    };
    const room = {
      version: 1, environmentId: "studio-grid", updatedAt: 10,
      objects: [
        { ...shape, id: "portal", kind: "link", linkUrl: "https://example.org/room", scale: [10, 10, 10] },
        { ...shape, id: "ok", position: [-5, 0, -1], modelDataUrl: location.origin + "/models/cube.glb" },
        { ...shape, id: "broken", position: [3, 0, -2], modelDataUrl: location.origin + "/index.html" },
        { ...shape, id: "missing", position: [1, 0, -2], modelDataUrl: location.origin + "/missing.glb" },
        { ...shape, id: "texture", position: [4, 0, -2], modelDataUrl: location.origin + "/bad-texture.glb" },
        { ...shape, id: "huge", position: [2, 0, -2], modelDataUrl: location.origin + "/huge.glb" },
      ],
    };
    localStorage.setItem("ekza.roomProgram.v1.1", JSON.stringify(room));
  });
  await page.route("**/huge.glb", (route) => route.fulfill({
    status: 200, headers: { "Content-Length": "99999999" }, body: "x",
  }));
  const textured = await readFile("public/models/platform.glb");
  const length = textured.readUInt32LE(12);
  const doc = JSON.parse(textured.subarray(20, 20 + length).toString());
  const image = doc.bufferViews[doc.images[0].bufferView];
  textured.writeUInt32BE(4096, 28 + length + image.byteOffset + 16);
  await page.route("**/bad-texture.glb", route => route.fulfill({ body: textured, contentType: "model/gltf-binary" }));
  await page.route("**/missing.glb", (route) => route.fulfill({ status: 404, body: "x" }));

  const waitScene = (room, phase) => page.waitForFunction(([id, state]) => {
    const { ekzaScene, ekzaRoom } = document.documentElement.dataset;
    return ekzaScene === state && ekzaRoom === id;
  }, [room, phase], { timeout: 25_000 });
  const waitModels = (count) => page.waitForFunction(
    (errors) => document.body.innerText.includes("model errors " + errors), count
  );
  const jump = page.getByRole("button", { name: "Jump", exact: true });
  await page.goto(origin + "/space/1?stats=1", { waitUntil: "domcontentloaded" });
  await waitScene("1", "ready");
  await page.getByText(/Offline · exploring locally/).waitFor();
  await page.getByRole("dialog").waitFor();
  assert.equal(await page.getByRole("link", { name: "Open link" }).getAttribute("href"), "https://example.org/room");
  await jump.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Stay here" }).click();
  await waitModels(4);
  assert.equal(context.pages().length, 1);
  assert.equal(new URL(page.url()).pathname, "/space/1");
  await jump.waitFor();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await jump.waitFor({ state: "hidden" });
  console.log("PASS offline guest, portal cancellation, isolated model errors, mobile chat");

  await page.evaluate(() => {
    const gl = document.querySelector("canvas").getContext("webgl2");
    window.loss = gl.getExtension("WEBGL_lose_context");
    if (!window.loss) throw new Error("The test browser must support WebGL context loss");
    window.loss.loseContext();
  });
  await waitScene("1", "loading");
  await page.evaluate(() => window.loss.restoreContext());
  await waitScene("1", "ready");
  const memory = process.argv.includes("--memory");
  const changes = memory ? 40 : process.argv.includes("--repeat") ? 20 : 1;
  const cdp = memory && await context.newCDPSession(page);
  const samples = [];
  const counts = new Map();
  for (let index = 0; index < changes; index++) {
    const room = index % 2 ? "1" : "2";
    await page.evaluate(([id, alternate]) => {
      if (alternate) {
        localStorage.setItem("ekza.avatar.default", id === "1" ? "witch" : "astronaut");
        window.dispatchEvent(new Event("ekza:avatar-changed"));
      }
      history.pushState({}, "", "/space/" + id + "?stats=1");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, [room, memory]);
    await waitScene(room, "ready");
    if (room === "1") await page.getByRole("button", { name: "Stay here" }).click();
    await waitModels(room === "1" ? 4 : 0);
    const resources = await page.evaluate(() =>
      document.body.innerText.match(/textures (\d+) · geometries (\d+)/)?.slice(1).map(Number)
    );
    assert.ok(resources, "expected Three.js resource counters");
    counts.set(room, [...(counts.get(room) ?? []), resources]);
    if (cdp && room === "1") {
      // Compare the same scene after each round trip and after R3F teardown.
      // GC here is for repeatable diagnostics only, never for gameplay.
      const cache = await page.evaluate(() => document.body.innerText.match(
        /VRM buffers (\d+) · ([\d.]+) MiB · pending (\d+)/
      )?.slice(1).map(Number));
      assert.ok(cache, "expected VRM byte counters");
      await cdp.send("HeapProfiler.collectGarbage");
      const { usedSize, backingStorageSize } = await cdp.send("Runtime.getHeapUsage");
      const { nodes, jsEventListeners } = await cdp.send("Memory.getDOMCounters");
      const mib = bytes => +(bytes / 1048576).toFixed(2);
      const sample = { cycle: samples.length + 1, heapMiB: mib(usedSize), backingMiB: mib(backingStorageSize),
        nodes, jsEventListeners, cache, resources };
      samples.push(sample);
      console.log("MEMORY", JSON.stringify(sample));
    }
  }
  if (memory) {
    // Compare post-warmup windows in the same room. Browser-internal counts
    // vary by version. Allow small changes but catch a per-route leak.
    const early = samples.slice(3, 8);
    const late = samples.slice(-5);
    const median = (window, get) => window.map(get).sort((a, b) => a - b)[2];
    const growth = get => median(late, get) - median(early, get);
    assert.equal(samples.length, 20);
    assert.ok(late.every(s => s.cache[0] === 2 && s.cache[2] === 0), "expected two loaded avatars");
    assert.ok(growth(s => s.backingMiB) <= 3, "backing storage continued growing");
    assert.ok(growth(s => s.jsEventListeners) <= 5, "listeners accumulated");
    assert.ok(growth(s => s.nodes) <= 5, "detached nodes accumulated");
    assert.ok(growth(s => s.resources[0]) <= 1, "textures accumulated");
    assert.ok(growth(s => s.resources[1]) <= 1, "geometries accumulated");
    console.log("PASS post-warmup resource bounds over 20 round trips");
  }
  assert.deepEqual(errors, []);
  console.log("PASS WebGL recovery and", changes, "room changes", JSON.stringify(Object.fromEntries(counts)));

  const failure = await context.newPage();
  await failure.route("**/assets/SpaceScene-*.js", (route) => route.abort());
  await failure.goto(origin + "/space/1", { waitUntil: "domcontentloaded" });
  await failure.waitForSelector('html[data-ekza-room="1"][data-ekza-scene="error"]');
  await failure.getByRole("button", { name: "Reload", exact: true }).waitFor();
  console.log("PASS scene chunk failure and reload control");
}

async function checkAvatarPicker(context, origin, webView) {
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await cdp.send("Emulation.setUserAgentOverride", {
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7" + (webView ? "; wv" : "") +
      ") AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
  });
  await page.goto(origin + "/space/2", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Avatars", exact: true }).click();
  await page.getByRole("button", { name: "Built-in", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Choose your avatar" });
  await dialog.waitFor();
  const files = dialog.locator('input[type=file]');
  assert.equal(await files.count(), webView ? 0 : 1);
  assert.equal((await dialog.innerText()).includes("pick a local file"), !webView);
  const link = "https://avatar.example.org/test.vrm";
  await page.route(link, route => route.fulfill({
    path: "public/avatars/defaults/astronaut.glb", headers: { "Access-Control-Allow-Origin": "*" },
  }));
  if (!webView) {
    const opened = page.waitForEvent("filechooser");
    await files.click();
    await (await opened).setFiles({
      name: "local.vrm", mimeType: "model/gltf-binary", buffer: await readFile("public/avatars/defaults/witch.glb"),
    });
    await dialog.getByText(/this device\/session only/).waitFor();
  }
  await dialog.locator('input[type=url]').fill(link);
  const requested = page.waitForRequest(link);
  await dialog.getByRole("button", { name: "Use link" }).click();
  await dialog.getByText("Custom avatar active (saved)").waitFor();
  await requested;
  await dialog.getByRole("button", { name: "Reset" }).click();
  await dialog.getByText(/Custom avatar active/).waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => localStorage.getItem("ekza.avatar.customUrl")), null);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS avatar picker", webView ? "Android WebView UA, link only" : "Android browser UA, file to link");
}

const outDir = await mkdtemp(join(tmpdir(), "ekza-web-"));
let server;
let browser;
try {
  process.env.VITE_SOCKET_URL = "http://127.0.0.1:1";
  await build({ build: { outDir, emptyOutDir: true }, logLevel: "error" });
  server = await preview({
    build: { outDir }, preview: { host: "127.0.0.1", port: 0, open: false }, logLevel: "error",
  });
  const { port } = server.httpServer.address();
  browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 810 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  });
  const origin = "http://127.0.0.1:" + port;
  await exercise(context, origin);
  for (const page of context.pages()) await page.close();
  await checkAvatarPicker(context, origin, false);
  await checkAvatarPicker(context, origin, true);
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
