// Real tabs in a shared browser profile, an independent visitor and a disposable
// Rust server. Inspect the other tab's received movement, not just its counter.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer, until } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const phone = process.argv.includes("--webkit");
await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  const browser = phone
    ? await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE })
    : await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
  const shared = await browser.newContext(phone
    ? { viewport: { width: 390, height: 792 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1120, height: 720 } });
  const errors = [];
  async function visit(context) {
    const page = await context.newPage();
    const events = [], joins = [], outbound = [];
    page.setDefaultTimeout(22000);
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const u = new URL(route.request().url());
      if (u.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
      return u.origin === url || ["blob:", "data:"].includes(u.protocol) ? route.continue() : route.abort();
    });
    page.on("websocket", socket => {
      socket.on("framesent", ({ payload }) => {
        if (typeof payload !== "string" || !payload.startsWith("42[")) return;
        const [type, data] = JSON.parse(payload.slice(2));
        if (type === "join-space") joins.push(data.presenceToken);
        if (type === "set user data") outbound.push(data);
      });
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload === "string" && payload.startsWith("42[")) events.push(JSON.parse(payload.slice(2)));
      });
    });
    const ready = () => page.waitForSelector('html[data-ekza-scene="ready"]');
    const online = n => page.getByTitle(n + " online in Space 1").waitFor();
    await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
    await ready();
    await until("guest join", () => joins.length && outbound.length);
    return { page, ready, online, events, joins, outbound };
  }
  try {
    const a = await visit(shared);
    const b = await visit(shared);
    await Promise.all([a.online(2), b.online(2)]);
    assert.ok(a.joins[0] && b.joins[0] && a.joins[0] !== b.joins[0]);
    const moves = () => a.events.filter(([event]) => event === "move").map(([, data]) => data.position);
    await until("distinct initial positions", () => moves().some(p => Math.abs(p[0]) > 1), 10000);
    await b.page.waitForTimeout(1300);
    const capture = async (page, name) => {
      if (process.env.MULTIPLAYER_PREVIEW) {
        await page.bringToFront();
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(process.env.MULTIPLAYER_PREVIEW, name + (phone ? "-phone" : "") + ".png") });
      }
    };
    await capture(b.page, "second");
    await capture(a.page, "first");
    await b.page.bringToFront();
    await b.page.keyboard.down("w");
    try { await until("first tab sees movement in second tab", () => moves().some(p => p[2] < 17.6), 7000); }
    finally { await b.page.keyboard.up("w"); }
    for (const peer of [a, b]) {
      assert.ok(!peer.events.some(([name]) => name === "presence superseded"));
      assert.match(peer.outbound[0].nickname, /^Guest [0-9]{4}$/);
      assert.equal(peer.outbound[0].avatar, "/avatars/defaults/orbit.glb");
    }
    console.log("PASS two same-profile guests, distinct spawns, focus changes and remote movement");
    const act = name => {
      const button = b.page.getByRole("button", { name, exact: true });
      return phone ? button.tap() : button.click();
    };
    await act("Play Light Loop");
    await a.page.locator(".hall-online").waitFor({ state: "detached" });
    await act("Back to Portal Hall");
    await Promise.all([a.online(2), b.online(2)]);
    assert.deepEqual(b.joins, [b.joins[0], b.joins[0]]);
    await b.page.reload({ waitUntil: "domcontentloaded" });
    await b.ready();
    await Promise.all([a.online(2), b.online(2)]);
    const c = await visit(await browser.newContext({ viewport: { width: 920, height: 660 } }));
    await Promise.all([a.online(3), b.online(3), c.online(3)]);
    await c.page.close();
    await a.online(2);
    await b.page.close();
    await a.page.locator(".hall-online").waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    console.log("PASS solo exit, same-tab return, reload, separate profile and clean departures");
  } finally {
    await browser.close();
  }
});
