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
const testHub = process.argv.includes("--hub");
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
  const hub = { models: 0, previews: 0, failList: testHub, damage: false };
  const events = [];
  page.setDefaultTimeout(testHub ? 45_000 : 18_000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => {
    if (msg.text().includes("[avatar] could not render model")) errors.push(msg.text());
  });
  await page.route("**/*", route => {
    const target = new URL(route.request().url());
    if (testHub && target.origin === "https://ekza.mypinata.cloud" && target.pathname.startsWith("/ipfs/")) {
      if (route.request().resourceType() === "image") hub.previews++;
      else if (target.href === hubModel) {
        hub.models++;
        if (hub.damage) {
          return route.fulfill({ body: Buffer.alloc(1888392), headers: { "Access-Control-Allow-Origin": "*" } });
        }
      } else if (hub.failList) return route.abort();
      return route.continue();
    }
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
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByText("Online", { exact: true }).waitFor();
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Ekza account").click();
  const dialog = page.getByRole("dialog", { name: "Ekza account" });
  await dialog.getByText("Registry Robert").waitFor();
  assert.equal(await dialog.getByText("Unapproved").count(), 0);
  return { page, button, dialog, errors, events, hub };
}

// Explicit opt-in because this exercises real Hub assets on the public gateway.
const hubModel = "https://ekza.mypinata.cloud/ipfs/QmYJpaKKhvH17ZxFMnA4nBQkS3GMzN1dKhH9ZxJsBLspgS";
async function exerciseHub({ page, button, hub, errors }, peer) {
  const reference = hubModel + "#ekza-hub";
  const saved = () => page.evaluate(() => localStorage.getItem("ekza.avatar.customUrl"));
  const dialog = page.getByRole("dialog", { name: "Choose your avatar" });
  const sample = dialog.getByRole("button", { name: /EYEWizard/ });
  const search = dialog.getByRole("searchbox");
  const collection = dialog.getByRole("combobox");
  const updates = () => peer.events.filter(([name, data]) => name === "new user" && data.userData.avatar === reference);
  const loads = await page.evaluate(() => window.modelLoads);
  const peerLoads = await peer.page.evaluate(() => window.modelLoads);
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Avatars").click();
  await button("Retry").waitFor();
  hub.failList = false;
  await button("Retry").click();
  await dialog.getByText("458", { exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll("dialog img").length === 18 &&
    Array.from(document.querySelectorAll("dialog img")).slice(0, 6).every(img => img.naturalWidth > 0));
  assert.ok(hub.previews <= 18 && hub.models === 0);
  const snap = async name => {
    const [stage, library, apply] = await Promise.all([".av-stage", ".av-library", ".av-apply"]
      .map(selector => dialog.locator(selector).boundingBox()));
    const { width, height } = page.viewportSize();
    if (width < height) {
      assert.ok(stage.width >= width * 0.9 && stage.y + stage.height <= library.y + 1, "stack the portrait preview above the grid");
      assert.ok(apply.y >= library.y + library.height - 1, "portrait action belongs below the grid");
    } else {
      assert.ok(stage.x + stage.width <= library.x + 1, "wide preview belongs beside the grid");
    }
    assert.ok(apply.height >= 44 && apply.y + apply.height <= height, "keep the action inside the viewport");
    if (process.env.EKZA_HUB_PREVIEW) await page.screenshot({ path: join(process.env.EKZA_HUB_PREVIEW, name + ".png") });
  };
  await snap("hub-portrait");
  await page.setViewportSize({ width: 1360, height: 900 });
  await button("Walk").click();
  assert.equal(await button("Walk").getAttribute("aria-pressed"), "true");
  await dialog.getByRole("slider").press("ArrowRight");
  assert.equal(await dialog.getByRole("slider").getAttribute("aria-valuenow"), "30");
  await button("Walk").click();
  await snap("hub-desktop");
  assert.equal(await collection.locator("option").count(), 8);
  await button("Show more").click();
  await search.fill("King Mutatio");
  await button("Clear filters").click();
  await collection.selectOption({ label: "100Avatars R2" });
  await search.fill("eye wizArd");
  await sample.waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => document.querySelector("dialog img")?.naturalWidth > 0);
  await snap("hub-landscape");
  console.log("PASS Hub catalogue, previews, filters, portrait and landscape WebKit");
  hub.damage = true;
  await sample.click();
  await dialog.getByRole("alert").filter({ hasText: /Could not load/ }).waitFor();
  assert.equal(await saved(), null);
  assert.equal(updates().length, 0);
  assert.equal(hub.models, 1);
  hub.damage = false;
  await button("Retry preview").click();
  await page.waitForSelector(".av-apply:enabled");
  await button("Favorite").click();
  await button("Saved").click();
  await sample.waitFor();
  await snap("hub-fitting");
  await page.setViewportSize({ width: 393, height: 750 });
  await button("Ekza Hub").click();
  await snap("hub-preview");
  assert.equal(await saved(), null);
  assert.equal(updates().length, 0, "a fitting should be private");
  await button("Close").click();
  await page.waitForFunction(() => window.models.size === 0);
  assert.equal(await saved(), null);
  await button("Avatars").click();
  await button("Saved").click();
  await sample.click();
  await button("Wear avatar").click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await saved(), reference);
  await until("Hub appearance on observer", () => updates().length > 0);
  for (const [view, previous] of [[page, loads], [peer.page, peerLoads]]) {
    await view.waitForFunction(n => window.models.size === 1 && window.modelLoads > n, previous);
  }
  assert.equal(hub.models, 2);
  assert.equal(peer.hub.models, 1);
  await page.getByText("Loading avatar…", { exact: true }).waitFor({ state: "hidden" });
  if (process.env.EKZA_HUB_PREVIEW) await page.screenshot({ path: join(process.env.EKZA_HUB_PREVIEW, "hub-equipped.png") });
  console.log("PASS favorite retained, preview private until confirmation, corrupt Hub bytes rejected before wear, both players load verified EYEWizard");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('html[data-ekza-scene="ready"]');
  await page.waitForFunction(() => window.models.size === 1 && window.modelLoads > 0);
  await button("Avatars").click();
  await sample.waitFor();
  assert.equal(await sample.getAttribute("aria-pressed"), "true");
  await button("Purchased").click();
  await dialog.getByText("Your avatars, in Space").waitFor();
  await dialog.getByRole("button", { name: "Select Wallet" }).click();
  await page.locator(".wallet-adapter-modal").waitFor();
  await dialog.waitFor({ state: "hidden" });
  await page.locator(".wallet-adapter-modal-button-close").click();
  await button("Back to avatars").click();
  await button("Built-in").click();
  await dialog.getByRole("button", { name: /Astronaut/ }).click();
  await button("Wear avatar").click();
  for (const view of [page, peer.page]) await view.waitForFunction(() => window.models.size === 0);
  assert.equal(await saved(), null);
  assert.deepEqual([...errors, ...peer.errors], []);
  console.log("PASS Hub reload, selected card, purchase tab and return to built-in");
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
        await client.button("Close").click();
        await client.button("Avatars").click();
        if (testHub) {
          await client.button("Retry").waitFor();
          if (client === alice) client.hub.failList = false;
        }
        await client.button("Built-in").click();
        await client.page.getByRole("button", { name: /Astronaut/ }).click();
        await client.button("Wear avatar").click();
        if (client === bob) assert.equal(await bob.page.evaluate(() => window.models.size), 1);
      }
      for (const client of [alice, bob]) {
        await client.page.waitForFunction(() => window.models.size === 0);
        await client.button("Open menu").click();
        await client.page.getByText("Online", { exact: true }).waitFor();
        await client.button("Close").click();
      }
      assert.equal(transfers, 3);
      assert.deepEqual([...alice.errors, ...bob.errors], []);
      console.log("PASS last local or remote renderer releases the shared model");
      if (testHub) await exerciseHub(bob, alice);
    } finally {
      await b?.close();
      await a.close();
    }
  }, { registryPort });
} finally {
  fixture.close();
  fixture.closeAllConnections();
}
