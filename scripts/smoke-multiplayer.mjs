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
    if (path.includes("#world=")) {
      // Inspect visible remote avatars at render time, not just the online counter.
      await page.addInitScript(() => {
        window.__THREE_DEVTOOLS__ = new EventTarget();
        window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: scene }) => {
          if (!scene.isScene) return;
          const before = scene.onBeforeRender;
          scene.onBeforeRender = function (gl, root, camera, target) {
            before.apply(this, arguments);
            if (target || !camera.isPerspectiveCamera || !location.hash.startsWith("#world=")) return;
            window.visitors = [];
            root.traverseVisible(object => {
              if (!object.userData.ekzaHasInitialRemotePosition) return;
              const pos = object.position.clone().setFromMatrixPosition(object.matrixWorld);
              const screen = pos.clone().project(camera);
              let model = false;
              object.traverseVisible(child => { if (child.isSkinnedMesh) model = true; });
              if (model && Math.abs(screen.x) < 0.95 && Math.abs(screen.y) < 0.95 && Math.abs(screen.z) < 1) {
                window.visitors.push(pos.toArray());
              }
            });
          };
        });
      });
    }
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
    await act("Avatars");
    await act("Sign in");
    await b.page.getByRole("link", { name: /Open Ekza Hub/ }).waitFor();
    await until("two separate visitors with the same account", () =>
      names().filter(name => name === "Player1").length === 2, 13000);
    await Promise.all([a.online(3), b.online(3), c.online(3)]);
    await act("Account");
    const logout = c.events.length;
    await act("Sign out of Space");
    await until("both tabs return to guest", () => {
      const visitors = c.events.slice(logout).filter(([name, data]) =>
        name === "new user" && /^Guest [0-9]{4}$/.test(data.userData.nickname));
      return new Set(visitors.map(([, data]) => data.id)).size === 2 && !names().includes("Player1");
    }, 14000);
    await Promise.all([a.online(3), b.online(3), c.online(3)]);
    console.log("PASS shared Hub account, separate presences and sign-out in both tabs");
    await c.page.close();
    await a.online(2);
    await b.page.close();
    await a.page.locator(".hall-online").waitFor({ state: "detached" });
    console.log("PASS solo exit, same-tab return, reload, separate profile and clean departures");
    await a.page.close();

    const sandbox = "/space/1#world=3";
    const enter = async () => visit(await browser.newContext(phone
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1100, height: 720 } }), sandbox);
    const first = await enter();
    const count = (peer, n) => peer.page.getByText(n + " online", { exact: true }).waitFor();
    await count(first, 1);
    const second = await enter();
    const together = async () => {
      await Promise.all([count(first, 2), count(second, 2)]);
      for (const peer of [first, second]) {
        await peer.page.bringToFront();
        await peer.page.waitForFunction(() => window.visitors?.length === 1);
      }
    };
    await together();
    for (const [peer, x, name] of [[first, 2.1, "sandbox-first"], [second, 0, "sandbox-second"]]) {
      await peer.page.bringToFront();
      await peer.page.waitForFunction(x => Math.abs(window.visitors?.[0]?.[0] - x) < 0.08, x);
      assert.deepEqual(peer.events.filter(([event]) => event === "presence ready")
        .map(([, data]) => data.roomId), ["1/world/3"]);
      assert.ok(!peer.events.some(([event]) => event === "room program state" || event === "room access"));
      await capture(peer.page, name);
    }
    await second.page.keyboard.down("w");
    try {
      await until("sandbox friend sees walking", () => first.events.some(([event, data]) =>
        event === "move" && data.position[0] > 1 && data.position[2] < 6.3));
    } finally { await second.page.keyboard.up("w"); }
    await first.page.bringToFront();
    await first.page.waitForFunction(() => window.visitors?.[0]?.[2] < 6.5);
    console.log("PASS independent Sandbox guests see both models in frame at separate spawns and real movement");
    const change = hash => second.page.evaluate(value => { location.hash = value; }, hash);
    await change("#world=2");
    await Promise.all([count(first, 1), count(second, 1)]);
    await first.page.waitForFunction(() => !window.visitors?.length);
    await change("#world=3.oi1-3");
    await second.page.getByText("Guest world").waitFor();
    await second.page.waitForURL(url + sandbox + ".mine");
    await count(first, 1);
    assert.equal(await second.page.locator(".oi-presence").count(), 0);
    await second.page.bringToFront();
    await second.page.getByRole("button", { name: "Back to my world" }).click();
    await second.page.getByText("Private world", { exact: true }).waitFor();
    await count(first, 1);
    await second.page.getByRole("button", { name: "My worlds" }).click();
    await second.page.getByRole("button", { name: "Join public Sandbox" }).click();
    await together();
    await second.page.reload({ waitUntil: "domcontentloaded" });
    await together();
    await Promise.all([first, second].map(peer => peer.page.evaluate(() => { location.hash = "#world=1"; })));
    await Promise.all([first, second].map(peer => until("both arrived in Mint lagoon", () =>
      peer.events.some(([event, data]) => event === "presence ready" && data.roomId === "1/world/1"))));
    await together();
    const positions = await Promise.all([first, second].map(peer => peer.page.evaluate(() => window.visitors[0][0])));
    assert.ok(Math.abs(positions[0] - positions[1]) > 1.9, "simultaneous arrivals overlap");
    await second.page.getByRole("button", { name: "Leave Orbit Isles" }).click();
    await count(first, 1);
    await first.page.waitForFunction(() => !window.visitors?.length);
    assert.deepEqual(errors, []);
    console.log("PASS separate world, private copy, rejoin, page reload, simultaneous arrivals and return to hall");
  } finally {
    await browser.close();
  }
}, { registryPort }));
