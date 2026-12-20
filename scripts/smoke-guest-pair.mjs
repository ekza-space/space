// Distinct browser engines join the same Rust server. Observe real peer
// packets without injecting a socket mock or touching a deployed world.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { withGuestCourse } from "./testing/guest-course.mjs";
import { until } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const ready = number => 'html[data-ekza-scene="ready"][data-ekza-room="' + number + '"]';
async function player(browser, url, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 810 } : { width: 960, height: 720 },
    isMobile: mobile, hasTouch: mobile,
  });
  page.setDefaultTimeout(20_000);
  const errors = [];
  const events = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("websocket", ws => {
    if (!ws.url().startsWith(url.replace("http:", "ws:") + "/guest/socket.io/")) errors.push("wrong socket");
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload === "string" && payload.startsWith("42[")) events.push(JSON.parse(payload.slice(2)));
    });
  });
  const packets = name => events.filter(([type]) => type === name).map(([, data]) => data);
  const room = async id => {
    await page.getByLabel("Choose space").selectOption(id);
    await page.waitForSelector(ready(id));
    await page.getByText("Online", { exact: true }).waitFor();
  };
  try {
    await page.goto(url + (mobile ? "/s/1" : "/space/1"), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(ready("1"));
    await page.getByText("Online", { exact: true }).waitFor();
    await page.waitForFunction(() => performance.getEntriesByName("ekza:avatar").length > 0);
    assert.equal(page.url(), url + "/space/1");
    for (const name of ["Choose space", "Choose avatar"]) {
      const box = await page.getByLabel(name).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44,
        browser.version() + " " + name + " target is " + box.width + " x " + box.height);
    }
    return { page, errors, packets, room };
  } catch (error) {
    console.error("Browser", browser.version(), errors, await page.locator("body").innerText(), events.map(([name]) => name).slice(-8));
    throw error;
  }
}

await withGuestCourse(async ({ url }) => {
  const desktop = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  let mobile;
  try {
    mobile = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
    console.log("Chromium", desktop.version(), "WebKit", mobile.version());
    const a = await player(desktop, url, false);
    const b = await player(mobile, url, true);
    const roster = () => b.packets("existing clients").at(-1) ?? {};
    await until("WebKit receives Chromium", () => Object.keys(roster()).length === 2);
    await until("Chromium receives WebKit", () => a.packets("new user").length > 0);
    const remoteId = a.packets("new user").at(-1).id;
    const localId = Object.keys(a.packets("existing clients")[0])[0];
    assert.deepEqual(Object.keys(roster()).sort(), [localId, remoteId].sort());
    assert.equal(roster()[localId].nickname, "Guest");
    console.log("First roster", Object.values(roster()).map(p => p.nickname));
    await b.page.getByLabel("Choose avatar").selectOption("astronaut");
    await until("avatar reaches Chromium", () => a.packets("new user").some(p => p.userData?.avatar?.endsWith("/astronaut.glb")));
    await delay(600);
    await a.page.keyboard.down("a");
    try {
      await until("WebKit receives leftward movement", () => b.packets("move").some(p => p.position[0] < 5.5));
    } finally {
      await a.page.keyboard.up("a");
    }
    await delay(500);
    if (process.env.GUEST_SCREENSHOT) await b.page.screenshot({ path: process.env.GUEST_SCREENSHOT });
    const jump = async () => {
      const before = a.packets("move").length;
      await b.page.getByRole("button", { name: "Jump", exact: true }).tap();
      await until("Chromium receives jump", () =>
        a.packets("move").slice(before).some(p => p.id === remoteId && p.position[1] > 2.9));
    };
    await jump();
    console.log("PASS invitation, avatar and movement in both directions");
    await b.room("2");
    await until("first room sees departure", () => a.packets("delete").includes(remoteId));
    assert.deepEqual(Object.keys(roster()), [remoteId], "only this player in the second room");
    await b.room("1");
    assert.deepEqual(Object.keys(roster()).sort(), [localId, remoteId].sort(), "one local player and one peer");
    await delay(500);
    await jump();
    assert.deepEqual([...a.errors, ...b.errors], []);
    console.log("PASS leave, return and jump with one peer");
  } finally {
    await mobile?.close();
    await desktop.close();
  }
}, "1@1,2@0");
