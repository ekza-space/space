// Run against an unmodified production build on loopback. Only GitHub's data
// responses change during the test. No git pushes, accounts or network required.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const base = new URL(process.env.BASE || "http://127.0.0.1:4173");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
const sdk = resolve(process.env.EKZA_GAME_SDK_DIR || join(import.meta.dirname, "../../space-game-sdk"));
const dir = await mkdtemp(join(tmpdir(), "ekza-shelf-"));
let browser;
try {
  const cli = (...args) => execFileSync(process.execPath, [join(sdk, "bin/ekza-game.mjs"), ...args], { cwd: dir });
  cli("init", "--html");
  cli("pack", "--html", "game.html", "--id", "starlight", "--title", "Starlight", "--out", "published");
  const releases = join(dir, "published/releases");
  const [releaseId] = await readdir(releases);
  const manifest = await readFile(join(releases, releaseId, "manifest.json"));
  const html = await readFile(join(releases, releaseId, "frame.html"));
  assert.equal(createHash("sha256").update(manifest).digest("hex"), releaseId);
  const raw = "https://raw.githubusercontent.com/";
  const catalog = raw + "ekza-space/space-games/main/catalog.json";
  const path = raw + "studio/demo/" + "a".repeat(40) + "/published/releases/" + releaseId + "/";
  const entry = { id: "starlight", title: "Starlight", releaseId, manifest: path + "manifest.json", mode: "frame", listed: true };
  const registry = { version: 1, entries: [], revokedReleaseIds: [] };
  let corrupt = false;
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? undefined : "chrome",
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.routeWebSocket("**/*", socket => socket.close());
  await page.route("**/*", route => {
    const url = route.request().url();
    const headers = { "access-control-allow-origin": "*" };
    if (url === catalog) return route.fulfill({ json: registry, headers });
    if (url === entry.manifest) return route.fulfill({ body: manifest, headers });
    if (url === path + "frame.html") return route.fulfill({ body: corrupt ? "<p>tampered</p>" : html, headers });
    if (new URL(url).origin === base.origin && route.request().method() === "GET") return route.continue();
    return route.abort();
  });

  await page.goto(base.origin + "/space/1?lang=en#games", { waitUntil: "domcontentloaded" });
  const started = await page.evaluate(() => performance.timeOrigin);
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const card = page.locator(".published-grid button").filter({ hasText: entry.title });
  const frame = page.frameLocator(".published-game iframe");
  const play = async () => {
    await card.click();
    await frame.locator("#star").waitFor();
    assert.equal(new URL(page.url()).hash, "#game/starlight");
    assert.equal(await page.locator(".published-game iframe").getAttribute("sandbox"), "allow-scripts");
    assert.equal(await frame.locator("#star").evaluate(() => window.origin), "null");
  };
  const denied = async () => {
    await card.click();
    await page.locator(".published-game[data-phase=error]").waitFor();
    assert.equal(await page.locator(".published-game iframe").count(), 0);
  };
  await page.locator(".published-shelf p:not([role])").waitFor();
  assert.equal(await card.count(), 0);
  registry.entries.push(entry);
  await refresh();
  await play();
  await frame.locator("#star").click();
  await frame.locator("#exit").click();
  await play();
  assert.equal(await frame.locator("#score").innerText(), "1");
  await page.locator(".published-control").click();
  assert.equal(await page.locator(".published-info a").getAttribute("href"),
    "https://github.com/studio/demo/tree/" + "a".repeat(40));
  await page.locator(".published-exit").click();
  await card.waitFor();
  registry.revokedReleaseIds.push(releaseId);
  await denied();
  await page.locator(".published-exit").click();
  await page.locator(".published-shelf p:not([role])").waitFor();
  assert.equal(await card.count(), 0);
  registry.revokedReleaseIds = [];
  corrupt = true;
  await refresh();
  await denied();
  corrupt = false;
  await page.locator(".published-status button").click();
  await frame.locator("#star").waitFor();
  assert.equal(await page.evaluate(() => performance.timeOrigin), started);
  assert.deepEqual(errors, []);
  console.log("PASS SDK release, live listing, isolated play, save, return, withdrawal, integrity failure and retry");
} finally {
  await browser?.close();
  await rm(dir, { recursive: true, force: true });
}
