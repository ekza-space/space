// Exercise the same map in independent desktop Chromium and mobile WebKit.
// Inspect the geometry sent to Three so a successful ack alone cannot pass.
import assert from "node:assert/strict";
import { mkdir, readFile, rmdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
await withRoomServer(async ({ dir, url, restart }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  const chrome = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
  const safari = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
  const errors = [];
  const address = url + "/space/1#world=3";
  const file = join(dir, "data/sandboxes/1.json");
  const data = async () => JSON.parse(await readFile(file, "utf8"));
  const desk = await chrome.newPage({ viewport: { width: 1100, height: 720 } });
  const phone = await safari.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const saved = p => p.getByText("Saved on server", { exact: true }).waitFor();
  const online = p => p.getByText("2 online", { exact: true }).waitFor();
  const capture = async (p, name) => {
    if (process.env.MULTIPLAYER_PREVIEW)
      await p.screenshot({ path: join(process.env.MULTIPLAYER_PREVIEW, name + ".png") });
  };
  // The personal slot has a saved block. Visiting the public map must leave it alone.
  const key = "ekza.isles.local.v1.3";
  const privateCode = "oi1-3AAE";
  const local = p => p.evaluate(k => localStorage.getItem(k), key);
  const seen = async (p, expected) => {
    await p.bringToFront();
    await saved(p);
    await p.waitForFunction(n => window.ground?.tiles === n, expected);
  };
  async function target(p, x, y, z, remove = false) {
    await p.bringToFront();
    const [left, top] = await p.evaluate(pos => window.ground.point(...pos), [x, y, z]);
    if (p === phone) await p.touchscreen.tap(left, top);
    else await p.mouse.click(left, top, { button: remove ? "right" : "left" });
  }
  try {
    for (const p of [desk, phone]) {
      p.setDefaultTimeout(15000);
      p.on("pageerror", e => errors.push(e.message));
      await p.route("**/*", route => {
        const u = new URL(route.request().url());
        if (u.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
        return u.origin === url || ["blob:", "data:"].includes(u.protocol) ? route.continue() : route.abort();
      });
      await p.addInitScript(({ key, privateCode }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, privateCode);
        window.__THREE_DEVTOOLS__ = new EventTarget();
        window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: scene }) => {
          if (!scene.isScene) return;
          const before = scene.onBeforeRender;
          scene.onBeforeRender = function (gl, root, camera, renderTarget) {
            before.apply(this, arguments);
            if (renderTarget || !camera.isPerspectiveCamera) return;
            root.traverseVisible(mesh => {
              if (!mesh.isMesh || !mesh.material.vertexColors || !mesh.material.isMeshBasicMaterial) return;
              const points = mesh.geometry.attributes.position;
              if (points.count < 4000 || window.ground?.mesh === mesh.geometry) return;
              const tops = new Set();
              for (let i = 0; i < points.count; i++) {
                if (points.getY(i) < 1.39) continue;
                const x = Math.round(points.getX(i) / 1.4), z = Math.round(points.getZ(i) / 1.4);
                // The inset top face sits 0.665 units from the cell centre.
                if (Math.abs(points.getX(i) - x * 1.4) < 0.68 && Math.abs(points.getZ(i) - z * 1.4) < 0.68)
                  tops.add(x + "," + z);
              }
              window.ground = { mesh: mesh.geometry, tiles: tops.size, point(x, y, z) {
                const v = camera.position.clone().set(1.4*x, 1.4*y, 1.4*z).project(camera);
                return [(1 + v.x) * gl.domElement.clientWidth / 2, (1 - v.y) * gl.domElement.clientHeight / 2];
              } };
            });
          };
        });
      }, { key, privateCode });
      await p.goto(address, { waitUntil: "domcontentloaded" });
      await seen(p, 0);
      await p.waitForTimeout(650);
    }
    await Promise.all([online(desk), online(phone)]);
    await button(desk, "Orchid").click();
    await target(desk, -2, 0, 1);
    await seen(phone, 1);
    await button(phone, "Glow").tap();
    await target(phone, 2, 0, 0);
    await seen(desk, 2);
    await seen(phone, 2);
    assert.deepEqual(Object.values((await data()).cells).sort(), [4, 6]);
    await capture(phone, "public-phone");
    await capture(desk, "public-desktop");
    console.log("PASS desktop placement visible on phone and touch placement visible on desktop");
    await target(desk, 2, 1, 0, true);
    await seen(phone, 1);
    assert.equal((await data()).revision, 3);
    await mkdir(file + ".tmp");
    await target(desk, 3, 0, 1);
    await button(desk, "World unavailable · Retry").waitFor();
    assert.equal((await data()).revision, 3);
    await rmdir(file + ".tmp");
    await button(desk, "World unavailable · Retry").click();
    await seen(desk, 1);
    console.log("PASS visitors can remove each other's blocks, failed writes stay unconfirmed, retry recovers");
    await button(phone, "Invite friends").tap();
    assert.equal(await phone.getByLabel("Shared Sandbox link").inputValue(), address);
    await button(phone, "Open my Blank canvas").tap();
    await phone.getByText("Private world").waitFor();
    await desk.getByText("1 online", { exact: true }).waitFor();
    assert.equal(await local(phone), privateCode);
    const joinedAt = await desk.evaluate(() => performance.getEntriesByName("ekza:online")[0].startTime);
    await restart();
    await desk.waitForFunction(previous => performance.getEntriesByName("ekza:online")
      .some(mark => mark.startTime > previous) && document.body.innerText.includes("Saved on server"), joinedAt);
    await seen(desk, 1);
    await button(phone, "My worlds").tap();
    await button(phone, "Join public Sandbox").tap();
    await Promise.all([online(phone), online(desk)]);
    await seen(phone, 1);
    await button(desk, "Lagoon").click();
    await target(desk, 2, 0, 1);
    await seen(phone, 2);
    await desk.reload({ waitUntil: "domcontentloaded" });
    await seen(desk, 2);
    await Promise.all([online(phone), online(desk)]);
    for (const peer of [desk, phone]) assert.equal(await local(peer), privateCode);
    assert.equal((await data()).revision, 4);
    assert.deepEqual(Object.values((await data()).cells).sort(), [3, 4]);
    assert.deepEqual(errors, []);
    console.log("PASS invite, private save isolation, server restart, rejoin and reload");
  } catch (error) {
    for (const p of [desk, phone]) {
      console.error(await p.evaluate(() => [window.ground?.tiles, document.body.innerText.slice(0, 200)]));
      await capture(p, p === desk ? "failure-desktop" : "failure-phone");
    }
    console.error("Errors", errors, await data().catch(() => "No save"));
    throw error;
  } finally {
    await chrome.close();
    await safari.close();
  }
});
