// Real tabs in a shared browser profile, an independent visitor and a disposable
// Rust server. Inspect the other tab's received movement, not just its counter.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withTestAccount } from "./testing/space-account.mjs";
import { withRoomServer, until } from "./testing/room-server.mjs";

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const phone = process.argv.includes("--webkit");
await withTestAccount(registryPort => withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  const browser = phone
    ? await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE })
    : await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
  const shared = await browser.newContext(phone
    ? { viewport: { width: 390, height: 792 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1120, height: 720 } });
  const errors = [];
  async function visit(context, path = "/space/1") {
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
    await page.goto(url + path, { waitUntil: "domcontentloaded" });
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
    await act("Portal map");
    await act("Visit gate");
    await act("Garden of Thoughts");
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
    // The Hub account is shared. Presence must remain per-tab through login
    // and sign-out, as observed by a third, independent browser profile.
    const names = () => {
      const people = new Map();
      for (const [name, data] of c.events) {
        if (name === "new user") people.set(data.id, data.userData.nickname);
        if (name === "delete") people.delete(data);
      }
      return [...people.values()];
    };
    await b.page.bringToFront();
    // Account access is part of the hall itself, including on a phone.
    await act("Sign in");
    await b.page.getByRole("link", { name: /Open Ekza Hub/ }).waitFor();
    await until("two separate visitors with the same account", () =>
      names().filter(name => name === "Player1").length === 2, 13000);
    await Promise.all([a.online(3), b.online(3), c.online(3)]);
    await b.page.getByRole("dialog", { name: "Sign in to Ekza" }).waitFor({ state: "hidden" });
    await a.page.getByRole("button", { name: "My profile", exact: true }).waitFor();
    await c.page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
    await act("My profile");
    await b.page.getByRole("dialog", { name: "Player1" }).getByRole("button", { name: "Edit profile" }).waitFor();
    await act("Edit profile");
    await b.page.locator('input[name=displayName]').fill("Ada");
    await b.page.locator('input[name=handle]').fill("ada-1");
    await b.page.locator('input[name=listed]').check();
    await b.page.locator(".player-card footer .pc-primary").click();
    await until("name updated in both tabs", () => names().filter(name => name === "Ada").length === 2, 13000);
    await b.page.locator(".pc-search input").fill("Ada");
    await b.page.locator(".pc-search input").press("Enter");
    await b.page.locator(".pc-search li").filter({ hasText: "@ada-1 · #10000001" }).waitFor();
    const logout = c.events.length;
    await act("Sign out of Space");
    await until("both tabs return to guest", () => {
      const visitors = c.events.slice(logout).filter(([name, data]) =>
        name === "new user" && /^Guest [0-9]{4}$/.test(data.userData.nickname));
      return new Set(visitors.map(([, data]) => data.id)).size === 2 && !names().includes("Ada");
    }, 14000);
    await Promise.all([a.online(3), b.online(3), c.online(3)]);
    await b.page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
    console.log("PASS shared Hub account, separate presences and sign-out in both tabs");
    await c.page.close();
    await a.online(2);
    await b.page.close();
    await a.page.locator(".hall-online").waitFor({ state: "detached" });
    console.log("PASS solo exit, same-tab return, reload, separate profile and clean departures");
    await a.page.close();

    const visitors = await Promise.all(["#world=3", "#build"].map(async hash => {
      const peer = await visit(await browser.newContext(phone
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
        : { viewport: { width: 1100, height: 720 } }), "/space/1" + hash);
      await peer.page.getByRole("button", { name: "Portal map" }).waitFor();
      return peer;
    }));
    for (const peer of visitors) {
      await peer.online(2);
      assert.deepEqual(peer.events.filter(([event]) => event === "presence ready")
        .map(([, data]) => data.roomId), ["1"]);
    }
    await visitors[0].page.close();
    await visitors[1].page.locator(".hall-online").waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    console.log("PASS retired destinations stay in the shared hall");
  } finally {
    await browser.close();
  }
}, { registryPort }));
