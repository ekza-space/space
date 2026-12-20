// Full production bundle, disposable Rust room server and local Registry v2.
// Separate browser contexts ensure each peer independently verifies the model.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { until, withRoomServer } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const bytes = await readFile("public/avatars/defaults/robert.glb");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const model = "/v1/studio/assets/" + sha256 + "/rendition";
const profile = { platform: "universal", profile: "vrm-humanoid-v1" };
let bad = true;
let transfers = 0;
let catalogueRequests = 0;
const fixture = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.url === "/v2/avatars?project=ekza-space&platform=universal&profile=vrm-humanoid-v1") {
    catalogueRequests++;
    const item = {
      id: "ekza:avatar:11111111-1111-4111-8111-111111111111",
      name: "Registry Robert", access: "free", license: { text: "CC0", attribution: "Polygonal-Mind" },
      origin: { kind: "studio", revisionId: "22222222-2222-4222-8222-222222222222" },
      renditions: [{ ...profile, format: "vrm0", sha256, sizeBytes: bytes.length, downloadUrl: origin + model }],
      projectSupport: [{ ...profile, projectId: "ekza-space", status: "approved" }],
    };
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ schema: "ekza.avatar.catalog.v2", count: 2,
      items: [item, { ...item, name: "Unapproved", projectSupport: [] }] }));
  }
  if (req.url === model) {
    transfers++;
    const copy = Buffer.from(bytes);
    if (bad) copy[copy.length - 1] ^= 1;
    res.setHeader("Content-Type", "model/gltf-binary");
    return res.end(copy);
  }
  res.writeHead(404).end();
});
fixture.listen(0, "127.0.0.1");
await once(fixture, "listening");
const registryPort = fixture.address().port;
const origin = "http://127.0.0.1:" + registryPort;

async function player(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = [];
  const events = [];
  page.setDefaultTimeout(18_000);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const target = new URL(route.request().url());
    if (target.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    if (target.origin === url || target.href === origin + model || ["blob:", "data:"].includes(target.protocol)) {
      return route.continue();
    }
    return route.abort();
  });
  await page.routeWebSocket("**/*", ws => {
    if (new URL(ws.url()).origin !== url.replace("http:", "ws:")) return ws.close();
    ws.connectToServer();
  });
  page.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload === "string" && payload.startsWith("42[")) events.push(JSON.parse(payload.slice(2)));
  }));
  // Observe only model Blob URLs. Count render loads separately from HTTP transfers.
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    const fetch = window.fetch;
    const models = window.models = new Set();
    window.modelLoads = 0;
    URL.createObjectURL = file => {
      const url = create(file);
      if (file.type === "model/gltf-binary") models.add(url);
      return url;
    };
    URL.revokeObjectURL = url => { models.delete(url); revoke(url); };
    window.fetch = function (request, options) {
      if (models.has(request.url || request)) window.modelLoads++;
      return fetch.call(this, request, options);
    };
  });
  await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('html[data-ekza-scene="ready"]');
  await page.getByText("Online", { exact: true }).waitFor();
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Ekza avatars").click();
  const dialog = page.getByRole("dialog", { name: "Ekza avatars" });
  await dialog.getByText("Registry Robert").waitFor();
  assert.equal(await dialog.getByText("Unapproved").count(), 0);
  return { page, button, dialog, errors, events };
}

try {
  await withRoomServer(async ({ dir, url }) => {
    process.env.VITE_SOCKET_URL = url;
    await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
    const a = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
    let b;
    try {
      b = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
      const alice = await player(a, url);
      const bob = await player(b, url);
      const updates = () => bob.events.filter(([name, data]) => name === "new user" && data.userData.avatar.startsWith("ekza-v2:"));
      await alice.button("Wear").click();
      await alice.dialog.getByRole("alert").filter({ hasText: /hash/i }).waitFor();
      assert.equal(transfers, 1);
      assert.equal(updates().length, 0);
      assert.equal(await alice.page.evaluate(() => window.models.size), 0);
      console.log("PASS damaged Registry bytes rejected before equip");
      bad = false;
      await alice.button("Wear").click();
      await alice.button("Wearing").waitFor();
      await until("second client receives the exact rendition", () => updates().length > 0);
      const reference = updates().at(-1)[1].userData.avatar;
      assert.equal(JSON.parse(reference.slice("ekza-v2:".length)).sha256, sha256);
      await bob.page.waitForFunction(() => window.modelLoads > 0 && window.models.size === 1);
      assert.equal(transfers, 3);
      await bob.button("Wear").click();
      await bob.button("Wearing").waitFor();
      assert.equal(transfers, 3, "second viewer should share their already verified model");
      assert.equal(catalogueRequests, 1);
      console.log("PASS Chromium and WebKit wear the verified VRM, peer and local renderer share the download");
      for (const client of [bob, alice]) {
        await client.dialog.getByRole("button", { name: "Close", exact: true }).click();
        await client.button("Avatar").click();
        await client.page.getByRole("button", { name: /Astronaut/ }).click();
        if (client === bob) assert.equal(await bob.page.evaluate(() => window.models.size), 1);
      }
      for (const client of [alice, bob]) {
        await client.page.waitForFunction(() => window.models.size === 0);
        await client.page.getByText("Online", { exact: true }).waitFor();
      }
      assert.equal(transfers, 3);
      assert.deepEqual([...alice.errors, ...bob.errors], []);
      console.log("PASS last local or remote renderer releases the shared model");
    } finally {
      await b?.close();
      await a.close();
    }
  }, { registryPort });
} finally {
  fixture.close();
  fixture.closeAllConnections();
}
