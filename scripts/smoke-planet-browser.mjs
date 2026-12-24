// Observe the same wall through two different browsers, without a wallet or live RPC.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./testing/room-server.mjs";
const { chromium, webkit } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright-core",
);

const button = (page, name) => page.getByRole("button", { name, exact: true });
const click = (page, name) => button(page, name).click();
const capture = async (page, name) => {
  if (!process.env.PLANET_PREVIEW) return;
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(process.env.PLANET_PREVIEW, name + ".png") });
};
async function prepare(page, url, errors) {
  page.setDefaultTimeout(12000);
  page.on("console", (m) => {
    if (/shader error|THREE.WebGLProgram|GL_INVALID_|framebuffer is incomplete/i.test(m.text()))
      errors.push(m.text().slice(0, 300));
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    return u.origin === url || ["data:", "blob:"].includes(u.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: scene }) => {
      if (!scene.isScene) return;
      const before = scene.onBeforeRender;
      scene.onBeforeRender = function (gl, root, camera, target) {
        before.apply(this, arguments);
        if (target) return;
        const furniture = root.getObjectByName("Room furniture");
        if (furniture) {
          window.items = furniture.children.map((piece) => {
            let loaded = false;
            piece.traverse((obj) => {
              if (obj.isMesh && obj.geometry.attributes.color) loaded = true;
            });
            const pos = piece.position.clone().setY(0.72).project(camera);
            return {
              prop: piece.userData.prop,
              x: piece.position.x,
              z: piece.position.z,
              angle: piece.rotation.y,
              loaded,
              px: ((1 + pos.x) * gl.domElement.clientWidth) / 2,
              py: ((1 - pos.y) * gl.domElement.clientHeight) / 2,
            };
          });
        }
        if (!camera.isPerspectiveCamera) return;
        root.traverseVisible((mesh) => {
          const image = mesh.material?.map?.image;
          if (
            mesh.isMesh &&
            image instanceof HTMLCanvasElement &&
            image.width === 960 &&
            image.height === 540
          )
            window.wall = image;
        });
      };
    });
  });
}
async function painted(page, x, y, color) {
  await page.bringToFront();
  await page.waitForFunction(
    ([x, y, color]) => {
      const actual = window.wall?.getContext("2d").getImageData(x, y, 1, 1).data;
      return actual && color.every((c, i) => actual[i] === c);
    },
    [x, y, color],
  );
}

async function sketch(page) {
  const box = await page.getByLabel("Drawing canvas").boundingBox();
  assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.01);
  const line = async (points) => {
    for (const [i, [x, y]] of points.entries()) {
      await page.mouse.move(box.x + (x * box.width) / 960, box.y + (y * box.height) / 540);
      if (!i) await page.mouse.down();
    }
    await page.mouse.up();
  };
  const curve = (x, y, rx, ry, from = 0, to = Math.PI * 2, angle = 0, n = 40) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = from + ((to - from) * i) / n;
      const a = rx * Math.cos(t),
        b = ry * Math.sin(t);
      return [x + a * Math.cos(angle) - b * Math.sin(angle), y + b * Math.cos(angle) + a * Math.sin(angle)];
    });
  const star = async (x, y, r) =>
    line(
      Array.from({ length: 9 }, (_, i) => {
        const d = i % 2 ? r * 0.28 : r;
        return [x + Math.cos((i * Math.PI) / 4) * d, y + Math.sin((i * Math.PI) / 4) * d];
      }),
    );
  await click(page, "Violet");
  await line(curve(480, 270, 163, 163));
  await click(page, "Undo");
  assert.ok(await button(page, "Save to wall").isDisabled());
  await click(page, "Redo");
  await click(page, "Sky");
  await line(curve(480, 270, 280, 65, -1, 4.14, -0.29, 65));
  await click(page, "Ink");
  await line([
    [415, 232],
    [415, 250],
  ]);
  await line([
    [529, 212],
    [529, 230],
  ]);
  await line(curve(476, 243, 33, 27, 0.24, 2.93, -0.17, 12));
  await click(page, "Pink");
  await line([
    [390, 273],
    [412, 268],
  ]);
  await line([
    [543, 247],
    [566, 242],
  ]);
  await click(page, "Sun");
  await star(232, 167, 47);
  await star(749, 369, 54);
  await click(page, "Rose");
  await star(678, 89, 24);
  await click(page, "Mint");
  await star(281, 449, 21);
  await line([[129, 260]]);
  await line([[817, 258]]);
}

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ envDir: false, build: { outDir: join(dir, "static") }, logLevel: "error" });
  const desktop = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
  const mobile = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
  const desk = await desktop.newPage({ viewport: { width: 1120, height: 740 } });
  const phone = await mobile.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  const go = (page, hash) => page.goto(url + "/space/1" + hash, { waitUntil: "domcontentloaded" });
  const saved = (page) => painted(page, 480, 107, [144, 87, 237]);
  const furnished = (page, n) =>
    page.waitForFunction((count) => window.items?.length === count && window.items.every((i) => i.loaded), n);
  try {
    for (const p of [desk, phone]) await prepare(p, url, errors);
    await go(desk, "");
    await button(desk, "Planet rooms").waitFor();
    await capture(desk, "hall");
    await click(desk, "Planet rooms");
    await button(desk, "Rent free · 1h").waitFor();
    await click(desk, "Select Nacre");
    await desk.getByRole("heading", { name: "Nacre" }).waitFor();
    await click(desk, "Select Vela");
    await capture(desk, "directory");
    await click(desk, "Rent free · 1h");
    await button(desk, "Paint wall").waitFor();
    await desk.waitForFunction(() => window.wall);
    await capture(desk, "empty");
    await click(desk, "Invite");
    assert.equal(await desk.getByLabel("Studio link").inputValue(), url + "/space/1#planet=1");
    await click(desk, "Close");
    console.log("PASS hall, planet selector, rental and safe invitation");
    await go(phone, "#planets");
    await phone.getByText("11 available").waitFor();
    await capture(phone, "mobile-directory");
    await click(phone, "Select Lyra");
    assert.equal(await phone.locator(".pr-directory").evaluate((el) => el.scrollTop), 0);
    await click(phone, "Select Vela");
    await click(phone, "Visit room");
    await phone.getByText(/2 online/).waitFor();
    await phone.getByText(/View only/).waitFor();
    assert.equal(await button(phone, "Paint wall").count(), 0);
    await phone.getByRole("group", { name: "Movement joystick" }).waitFor();
    await desk.getByText(/2 online/).waitFor();
    await click(desk, "Paint wall");
    await sketch(desk);
    await capture(desk, "painter");
    const download = desk.waitForEvent("download");
    await click(desk, "Download PNG");
    assert.equal((await download).suggestedFilename(), "ekza-planet-1.png");
    await click(desk, "Save to wall");
    await saved(desk);
    await saved(phone);
    assert.equal(await button(phone, "Furnish").count(), 0);
    await click(desk, "Furnish");
    const names = [
      "Cloud Sofa",
      "Tidal Piano",
      "Banana Palm",
      "Apricot Chair",
      "Sunday Table",
      "Sunset Lamp",
      "Orbit Shelf",
      "Solstice Rug",
    ];
    for (const name of names) await click(desk, "Add " + name);
    await furnished(desk, names.length);
    await capture(desk, "furnish");
    await click(desk, "Remove");
    await furnished(desk, 7);
    await click(desk, "Undo");
    await furnished(desk, 8);
    const origin = await desk.evaluate(() => window.items[0]);
    await desk.mouse.move(origin.px, origin.py);
    await desk.mouse.down();
    await desk.mouse.move(origin.px + 58, origin.py + 22, { steps: 5 });
    await desk.mouse.up();
    await desk.waitForFunction((x) => window.items[0].x !== x, origin.x);
    await click(desk, "Rotate");
    await desk.waitForFunction(() => window.items[0].angle > 0);
    await click(desk, "Undo");
    await click(desk, "Undo");
    await desk.waitForFunction((x) => window.items[0].x === x, origin.x);
    await click(desk, "Save room");
    await button(desk, "Paint wall").waitFor();
    await furnished(phone, 8);
    await saved(phone);
    await capture(phone, "mobile-visit");
    await phone.setViewportSize({ width: 844, height: 390 });
    await capture(phone, "visitor-wide");
    await button(phone, "View wall").tap();
    const preview = await phone
      .getByLabel("Public painting")
      .evaluate((canvas) => Array.from(canvas.getContext("2d").getImageData(480, 107, 1, 1).data));
    assert.deepEqual(preview, [144, 87, 237, 255]);
    assert.equal(await button(phone, "Save to wall").count(), 0);
    await button(phone, "Close gallery").tap();
    await phone.setViewportSize({ width: 390, height: 844 });
    await capture(desk, "studio");
    console.log("PASS Chrome painter, undo, redo, PNG and live WebKit visitor texture");
    await desk.reload({ waitUntil: "domcontentloaded" });
    await furnished(desk, 8);
    await button(desk, "Paint wall").waitFor();
    await saved(desk);
    await click(desk, "Paint wall");
    await click(desk, "Clear");
    await click(desk, "Close painter");
    await click(desk, "Discard");
    await saved(desk);
    await click(desk, "End rental");
    await click(desk, "Clear and release");
    await desk.getByText("12 available").waitFor();
    await button(phone, "Rent free · 1h").tap();
    await furnished(phone, 0);
    await capture(phone, "mobile-studio");
    await button(phone, "Furnish").tap();
    for (const name of names.slice(0, 3)) await button(phone, "Add " + name).tap();
    await furnished(phone, 3);
    await capture(phone, "phone-furnish");
    await button(phone, "Rotate").tap();
    const rect = await phone.locator(".pf-viewport").boundingBox();
    await phone.touchscreen.tap(rect.x + rect.width * 0.56, rect.y + rect.height * 0.5);
    await phone.waitForFunction(() => window.items[2].x > 0);
    await phone.setViewportSize({ width: 844, height: 390 });
    await capture(phone, "phone-furnish-wide");
    await button(phone, "Save room").tap();
    await button(phone, "Paint wall").waitFor();
    await phone.setViewportSize({ width: 390, height: 844 });
    console.log("PASS 8 Hub props, moved, rotated, saved, visited, released and furnished on mobile");
    assert.equal(await button(phone, "View wall").count(), 0);
    await button(phone, "Paint wall").tap();
    const canvas = phone.getByLabel("Drawing canvas");
    await button(phone, "Blue").tap();
    const tap = async () => {
      const box = await canvas.boundingBox();
      assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.01);
      assert.ok(box.width > 300);
      await phone.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    await tap();
    await capture(phone, "mobile-paint");
    await phone.setViewportSize({ width: 844, height: 390 });
    await tap();
    await capture(phone, "mobile-wide");
    for (const [width, height] of [
      [320, 568],
      [667, 375],
      [844, 390],
    ]) {
      await phone.setViewportSize({ width, height });
      await phone.waitForFunction((w) => window.innerWidth === w, width);
      const fits = await phone
        .locator(".pr-editor")
        .evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight);
      assert.ok(fits, "painter fits " + width + " × " + height);
    }
    await button(phone, "Save to wall").tap();
    await painted(phone, 480, 270, [51, 103, 255]);
    await furnished(phone, 3);
    console.log("PASS reload, release, re-rental and WebKit touch in both orientations");
    await go(phone, "");
    await button(phone, "Planet rooms").waitFor();
    await capture(phone, "hall-wide");
    await phone.setViewportSize({ width: 390, height: 844 });
    await capture(phone, "mobile-hall");
    await desk.goto(url + "/mint", { waitUntil: "domcontentloaded" });
    await desk.getByRole("link", { name: "Explore demo planets" }).waitFor();
    await capture(desk, "mint");
    await desk.getByRole("link", { name: "Explore demo planets" }).click();
    await desk.getByText("11 available").waitFor();
    assert.equal(desk.url(), url + "/space/1#planets");
    assert.deepEqual(errors, []);
    console.log("PASS mint entry, no page errors");
  } catch (e) {
    for (const [p, name] of [
      [desk, "error-desktop"],
      [phone, "error-mobile"],
    ]) {
      console.error(name, p.url(), (await p.locator("body").innerText()).slice(0, 300));
      await capture(p, name);
    }
    throw e;
  } finally {
    await desktop.close();
    await mobile.close();
  }
});
