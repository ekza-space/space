// Swap real web builds on the same origin while the v3 server keeps running.
// The pre-v3 client comes from Git, including its original browser test entry.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rename, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { STARTER_COURSE } from "../src/features/world-builder/starterCourse.ts";
import { backupRooms, compareRooms, restoreRooms } from "./room-snapshot.mjs";
import { withRoomServer } from "./testing/room-server.mjs";
import { testWallet, prepareClient, editor } from "./testing/room-editor.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const previous = "904248e4f8e3273f5404d4d36a50ffbf07ea8ff7";
const oldShell = "5c109983447e02d13c3535ecc3e1bc958a735427";
const wallet = testWallet();
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 4_000_000 });
const record = (dir, id) => join(dir, "data/rooms", id + ".json");
const state = async (dir, id) => JSON.parse(await readFile(record(dir, id), "utf8")).state;

async function prepareData(dir) {
  const source = join(dir, "original");
  const backup = join(dir, "backup");
  await mkdir(join(source, "rooms"), { recursive: true });
  for (const version of [1, 2, 3]) {
    const objects = version === 3 ? structuredClone(STARTER_COURSE.state.objects) : [
      { id: "p0", kind: "cube", color: "#aa5566", position: [version, 1, 0] },
      { id: "p1", kind: "sphere", color: "#aa66ff", position: [12, 2, 1] },
    ].map(o => ({ ...o, label: o.id, scale: [1, 1, 1], rotation: [0, 0, 0] }));
    // The legacy test editor addresses the first object by this ID.
    objects[0].id = "p0";
    await writeFile(join(source, "rooms", version + ".json"), JSON.stringify({
      revision: 10 + version, state: { version, environmentId: "studio-grid", updatedAt: 1, objects },
    }));
  }
  await backupRooms(source, backup);
  await restoreRooms(backup, join(dir, "data"));
  assert.deepEqual(await compareRooms(backup, join(dir, "data")), []);
}

async function oldTree(dir) {
  const root = join(dir, "old");
  const archive = join(dir, "old.tar");
  await mkdir(root);
  git("archive", "--format=tar", "--output=" + archive, previous, "src", "sdk", "public",
    "scripts/testing/editor.jsx", "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts",
    "index.html", "play.html", "tailwind.config.js", ".postcssrc");
  execFileSync("tar", ["-xf", archive, "-C", root]);
  if ((await readFile(join(root, "package-lock.json"))).equals(await readFile("package-lock.json"))) {
    await symlink(join(process.cwd(), "node_modules"), join(root, "node_modules"), "dir");
  } else {
    // Keep the legacy client on its original SDK even after the current one changes.
    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm",
      ["ci", "--prefer-offline", "--no-audit", "--no-fund"],
      { cwd: root, stdio: "inherit" });
  }
  return root;
}

// Run the exact JS probes from the previous wrappers in both browser engines.
// This covers the document contract, not native WebView lifecycle or signing.
function previousProbes() {
  const swift = git("show", oldShell + ":mobile/ios/EkzaSpace/SpaceLink.swift");
  const java = git("show", oldShell + ":mobile/android/app/src/main/java/com/wotori/ekzaspace/SceneCheck.java");
  const ios = swift.match(/static let probe = """([\s\S]*?)"""/)[1].trim();
  const android = java.split("static final String PROBE = ")[1].split(";\n")[0]
    .split(/\n\s*\+ /).map(line => JSON.parse(line)).join("");
  return [ios, android];
}

async function view(page, url, dir, id) {
  const expected = await state(dir, id);
  // Force each build to acquire the objects from the running server.
  const key = "ekza.roomProgram.v" + expected.version + "." + id;
  if (page.url().startsWith(url + "/")) await page.evaluate(key => localStorage.removeItem(key), key);
  const response = await page.goto(url + "/space/" + id, { waitUntil: "domcontentloaded" });
  assert.equal(response.status(), 200);
  assert.equal(await response.text(), await readFile(join(dir, "static/index.html"), "utf8"));
  await page.waitForFunction(number => document.documentElement.dataset.ekzaScene === "ready"
    && document.documentElement.dataset.ekzaRoom === number
    && performance.getEntriesByName("ekza:online").length > 0, String(id), { timeout: 25_000 });
  for (const probe of previousProbes()) assert.equal(await page.evaluate(probe), "ready:" + id);
  await page.waitForFunction(([key, updatedAt]) => JSON.parse(localStorage.getItem(key))?.updatedAt === updatedAt,
    [key, expected.updatedAt], { timeout: 5_000 });
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  // Rust's Vec<f32> serializes e.g. pi/2 as 1.5707964. Compare only
  // transforms at wire precision. Backup copies must still match byte-for-byte.
  const onWire = objects => objects.map(o => ({
    ...o, position: o.position.map(Math.fround), rotation: o.rotation.map(Math.fround), scale: o.scale.map(Math.fround),
  }));
  assert.deepEqual(onWire(stored.objects), onWire(expected.objects));
  assert.equal(stored.version, expected.version);
}

async function isolated(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 810 }, isMobile: true, hasTouch: true });
  await context.route("**/*", route => {
    const target = new URL(route.request().url());
    if (target.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    return target.origin === url || ["blob:", "data:"].includes(target.protocol) ? route.continue() : route.abort();
  });
  return context;
}

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  const current = join(dir, "static");
  const legacy = join(dir, "rollback");
  const parked = join(dir, "parked");
  for (const [root, outDir] of [[process.cwd(), current], [await oldTree(dir), legacy]]) {
    // Both releases use HTML entry paths relative to the build process cwd.
    execFileSync(process.execPath, [join(root, "node_modules/vite/bin/vite.js"),
      "build", "--logLevel", "error", "--outDir", outDir], { cwd: root, stdio: "inherit" });
    if (outDir === legacy) await prepareClient(outDir, url, root);
  }
  assert.notEqual(await readFile(join(current, "index.html"), "utf8"), await readFile(join(legacy, "index.html"), "utf8"));
  console.log("PASS built two distinct sites from current and", previous);
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  let safari;
  const errors = [];
  try {
    safari = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
    const viewers = [];
    for (const engine of [browser, safari]) {
      const page = await (await isolated(engine, url)).newPage();
      page.on("pageerror", e => errors.push(e.message));
      viewers.push(page);
    }
    const check = async (...ids) => {
      for (const id of ids) for (const page of viewers) await view(page, url, dir, id);
      assert.deepEqual(errors, []);
    };
    await check(1, 2, 3);
    console.log("PASS restored v1, v2 and v3 objects and previous shell probes");
    await rename(current, parked);
    await rename(legacy, current);
    await check(1, 2);
    const old = await editor(await isolated(browser, url), url, wallet, errors);
    for (const id of [1, 2]) {
      if (id !== 1) await old.act("go", String(id));
      const saved = { roomId: String(id), allowed: true, status: "saved", version: id, count: 2 };
      await old.wait({ ...saved, revision: 10 + id, x: id });
      const objects = (await state(dir, id)).objects;
      await old.act("edit", id + 10);
      await old.wait({ ...saved, revision: 11 + id, x: id + 10 });
      objects[0].position[0] += 10;
      assert.deepEqual((await state(dir, id)).objects, objects);
    }
    const level = await readFile(record(dir, 3));
    await old.act("go", "3");
    await old.wait({ roomId: "3", revision: 13, allowed: true, count: 4 });
    await old.act("edit", 19);
    await old.wait({ status: "invalid_state", revision: 13 });
    assert.equal(old.writes.at(-1).writerVersion, 2);
    assert.ok(level.equals(await readFile(record(dir, 3))));
    console.log("PASS legacy writer saved v1/v2 and could not overwrite v3");
    await old.page.context().close();
    await rename(current, legacy);
    await rename(parked, current);
    await check(1, 2, 3);
    const changes = await compareRooms(join(dir, "backup"), join(dir, "data"));
    assert.deepEqual(changes, [1, 2].map(id => ({ id, reason: "advanced", before: 10 + id, after: 11 + id })));
    console.log("PASS current web restored with both edits, original level and matching inventory");
  } finally {
    await safari?.close();
    await browser.close();
  }
}, { moderators: [wallet.address], prepareData });
