// Exercise actual walk-throughs, camera changes and server invitations on a
// disposable client and room server. No public player data or external network.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { io } from "socket.io-client";
import { withRoomServer } from "./testing/room-server.mjs";

const { webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  await build({ build: { outDir: join(dir, "static") }, logLevel: "error" });
  const browser = await webkit.launch({ executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE });
  const page = await browser.newPage({ locale: "en-US", viewport: { width: 992, height: 665 }, hasTouch: true, isMobile: true });
  const errors = [], writes = [], hallAssets = [], guests = [];
  page.setDefaultTimeout(25_000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (/shader error|THREE.WebGLProgram|GL_INVALID_|framebuffer is incomplete/i.test(message.text()))
      errors.push(message.text().slice(0, 400));
  });
  await page.route("**/*", route => {
    const target = new URL(route.request().url());
    if (target.pathname.startsWith("/_vercel/")) return route.fulfill({ status: 204 });
    if (/\/(?:hall|collision)-.*\.glb$/.test(target.pathname)) hallAssets.push(target.pathname);
    return target.origin === url || ["blob:", "data:"].includes(target.protocol) ? route.continue() : route.abort();
  });
  await page.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
    const server = socket.connectToServer();
    socket.onMessage(payload => {
      if (/room program update/.test(String(payload))) writes.push("room edit");
      if (typeof payload === "string" && payload.startsWith('42["set user data"'))
        guests.push(JSON.parse(payload.slice(2))[1].nickname);
      server.send(payload);
    });
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const tap = name => button(name).tap();
  const ready = () => page.waitForSelector('html[data-ekza-scene="ready"]');
  const visit = async name => {
    await tap("Portal map");
    await tap("Visit gate");
    await tap(name);
    await button("Enter " + name).waitFor();
  };
  const run = "Back to Portal Hall";
  const isles = "Leave Orbit Isles";
  const picker = page.getByRole("dialog", { name: "Orbit Isles" });
  const walk = async (name, exit, hash) => {
    const builds = name === "Orbit Isles";
    await visit(name);
    await page.keyboard.down("w");
    try { await (builds ? picker : button(exit)).waitFor(); }
    finally { await page.keyboard.up("w"); }
    if (builds) {
      await tap("Mint lagoon");
      await button(exit).waitFor();
    }
    assert.equal(new URL(page.url()).hash, hash);
    await tap(exit);
    await button("Portal map").waitFor();
    assert.equal(new URL(page.url()).hash, "");
    console.log("PASS walk through", name, "to", hash);
  };
  try {
    await page.goto(url + "/space/1#world=1", { waitUntil: "domcontentloaded" });
    await ready();
    assert.deepEqual(hallAssets, []);
    await tap(isles);
    await button("Portal map").waitFor();
    const peer = io(url, { transports: ["websocket"], extraHeaders: { Origin: url } });
    peer.on("connect", () => {
      peer.emit("set user data", { nickname: "Observer", avatar: "/avatars/defaults/orbit.glb" });
      peer.emit("join-space", "1");
    });
    try {
      await page.getByTitle("2 online in Space 1").waitFor();
      assert.match(guests.at(-1), /^Guest [0-9]{4}$/);
      peer.emit("move", { position: [0, 1.25, 18.25], rotation: 0 });
      await page.waitForTimeout(300);
    } finally { peer.disconnect(); }
    await page.locator(".hall-online").waitFor({ state: "detached" });
    console.log("PASS guest display name and live arrival and departure count");
    await tap("First person");
    await tap("Show avatar");
    await tap("Portal map");
    for (const [width, height] of [[320,568], [390,765], [568,320], [812,358], [932,430], [1200,790], [768,1024], [992,665]]) {
      await page.setViewportSize({ width, height });
      // Resize is delivered on the next frame, which can run late during
      // shader compilation in a software WebKit renderer.
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal(await page.locator(".hall-pin").count(), 15);
      const overlaps = await page.locator(".hall-map button").evaluateAll(buttons => {
        const overlaps = [];
        for (const button of buttons) {
          const a = button.getBoundingClientRect();
          const hit = document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2);
          if (!button.contains(hit) || a.left < 0 || a.top < 0 || a.right > innerWidth ||
              a.bottom > innerHeight || a.height < 44 || a.width < 44) overlaps.push(button.innerText);
          for (const other of buttons) {
            if (other === button) continue;
            const b = other.getBoundingClientRect();
            if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
              overlaps.push([button.innerText, other.innerText]);
          }
        }
        return overlaps;
      });
      assert.deepEqual(overlaps, [], "map at " + width + "x" + height + " " + JSON.stringify(overlaps));
    }
    await tap("Surprise me");
    await button("Portal map").waitFor();
    await tap("Portal map");
    await page.getByText("2 / 15 explored", { exact: true }).waitFor();
    await tap("Return to start");
    await visit("Random World");
    for (const [name, hash] of [["Chess club", "#club"], ["Grand piano", "#piano"], ["Math studio", "#academy"], ["Agora", "#agora"]]) {
      await walk(name, "Return to Portal Hall", hash);
      await button("Enter " + name).waitFor();
    }
    await walk("Orbit Isles", isles, "#world=1");
    await tap("Portal map");
    for (const old of ["Sandbox", "Petal Peaks"]) assert.equal(await button(old).count(), 0);
    await tap("Orbit Isles");
    await picker.waitFor();
    for (const [width, height] of [[320,568], [568,320], [402,874], [992,665]]) {
      await page.setViewportSize({width, height});
      await picker.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const bounds = await picker.boundingBox();
      if (height > width) assert.deepEqual(bounds, { x: 0, y: 0, width, height });
      else assert.ok(bounds.width < width && bounds.height < height);
      const visible = await picker.locator("button").evaluateAll(buttons => buttons.every(b => {
        const r = b.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
          r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
      }));
      assert.ok(visible, "island picker at " + width + "x" + height);
    }
    await tap("Close");
    await button("Walk").waitFor();
    await tap("Walk");
    await page.keyboard.press("e");
    await picker.waitFor();
    await page.keyboard.press("Escape");
    await button("Enter Orbit Isles").waitFor();
    for (const [name, hash] of [
      ["Petal peaks", "#world=2"], ["Blank canvas", "#world=3.mine"], ["Public Sandbox", "#world=3"],
    ]) {
      await tap("Portal map");
      await tap("Orbit Isles");
      await tap(name);
      await button(hash === "#world=3" ? "Sandbox details" : "My worlds").waitFor();
      assert.equal(new URL(page.url()).hash, hash);
      await tap(isles);
      await button("Portal map").waitFor();
    }
    console.log("PASS one Orbit Isles picker, all three personal worlds and the public Sandbox");
    for (const [name, hash] of [["Sun Vault", "#game=vault"], ["Petal Pop", "#game=bloom"]]) {
      await tap("Portal map");
      await tap(name);
      await button("Play").waitFor();
      assert.equal(new URL(page.url()).hash, hash);
      await tap(run);
      await button("Portal map").waitFor();
    }
    await walk("Nightshift", run, "#nightshift");
    await button("Enter Nightshift").waitFor();
    await visit("Fablewood");
    await page.keyboard.down("w");
    try { await button("Leave Fablewood").waitFor(); }
    finally { await page.keyboard.up("w"); }
    assert.equal(new URL(page.url()).hash, "#forest");
    await page.setViewportSize({ width: 390, height: 765 });
    const stick = page.getByRole("group", { name: "Movement joystick" });
    await stick.waitFor();
    await page.waitForTimeout(900);
    const pad = await stick.boundingBox();
    assert.ok(Math.abs(pad.x + pad.width / 2 - 195) < 2);
    // WebKit's synthetic desktop mouse can land outside the resized mobile
    // viewport. Exercise actual touchscreen input and verify both edges.
    await stick.evaluate(el => {
      window.addEventListener("pointerdown", () => {
        const knob = el.firstElementChild.getBoundingClientRect();
        const pad = el.getBoundingClientRect();
        el.dataset.testDisplacement = String(knob.top + knob.height / 2 - pad.top - pad.height / 2);
      }, { once: true });
    });
    await page.touchscreen.tap(195, pad.y + 14);
    assert.ok(Number(await stick.getAttribute("data-test-displacement")) < -20);
    const knob = await stick.locator("div").boundingBox();
    assert.ok(Math.abs(knob.y + knob.height / 2 - pad.y - pad.height / 2) < 2);
    await page.keyboard.down("w");
    try { await button("Water sprout").waitFor({ timeout: 6000 }); }
    finally { await page.keyboard.up("w"); }
    await tap("Water sprout");
    await page.getByText("Watered! Step away, then return", { exact: true }).waitFor();
    await tap("Open field guide");
    await tap("Hilltop");
    await tap("Leave Fablewood");
    await button("Enter Fablewood").waitFor();
    await tap("Enter Fablewood");
    await button("Face the return portal").waitFor();
    await ready();
    // The portal is northwest of spawn. A touch should align the camera,
    // after which walking straight ahead passes through the aperture.
    await tap("Face the return portal");
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".fw-map canvas");
      const ctx = canvas?.getContext("2d");
      if (!ctx) return false;
      // The camera eases into position. Wait for the purple marker to
      // straddle the heading, not just brush it with its leading edge.
      const mid = canvas.width / 2;
      return [-13, 13].every(offset => {
        const pixels = ctx.getImageData(mid + offset, mid * .55, 1, mid * .35).data;
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i+2] > 230 && pixels[i] < 200 && pixels[i+1] < 150) return true;
        return false;
      });
    });
    await page.keyboard.down("w");
    try { await button("Portal map").waitFor({ timeout: 5000 }); }
    finally { await page.keyboard.up("w"); }
    await button("Enter Fablewood").waitFor();
    assert.equal(new URL(page.url()).hash, "");
    console.log("PASS touch minimap, walk through meadow portal and return to Forest approach");
    await page.setViewportSize({ width: 992, height: 665 });
    await tap("Enter Fablewood");
    await page.locator('[aria-label="Rosecap 1 / 3"]').waitFor();
    await tap("Open field guide");
    await tap("Pine Run ↗");
    await button(run).waitFor();
    assert.equal(new URL(page.url()).hash, "#run=pines");
    await tap(run);
    await button("Portal map").waitFor();
    console.log("PASS Fablewood, walking, watering, travel, returning to a saved basket and Pine Run");
    await walk("Sun Vault", run, "#game=vault");
    await walk("Petal Pop", run, "#game=bloom");
    await walk("Sky Trail", "Leave Sky Trail", "#build");
    await walk("Sunset Rise", run, "#run=sunset");
    await walk("Ice Run", run, "#run=ice");
    await walk("Computronium", run, "#run=sunset");
    await walk("Servers", run, "#run=ice");
    await visit("Computronium");
    await page.keyboard.press("e");
    await page.locator('[data-experience-status="ready"]').waitFor();
    await tap("Exit game");
    await button("Portal map").waitFor();
    await visit("Servers");
    await tap("Enter Servers");
    const input = page.getByLabel("Space number or HTTPS invitation");
    await input.fill("https://example.org/join/demo");
    await tap("Review example.org");
    const link = page.getByRole("link", { name: "Open link" });
    assert.equal(await link.getAttribute("href"), "https://example.org/join/demo");
    assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
    await tap("Stay here");
    await input.fill("2");
    await tap("Pin to my servers");
    await tap("Space #2");
    await page.waitForURL(url + "/space/2");
    await ready();
    await button("Build a world").waitFor();
    await tap("← Portal Hall");
    await ready();
    await tap("Portal map");
    await tap("Servers");
    await tap("Unpin Space #2");
    await tap("Play Bloom Garden solo");
    await button(run).waitFor();
    await tap(run);
    await button("Portal map").waitFor();
    await tap("Portal map");
    await page.getByText("15 / 15 explored", { exact: true }).waitFor();
    assert.equal(await page.locator('.hall-pin[data-explored="true"]').count(), 15);
    await tap("Games");
    await page.setViewportSize({width:390,height:765});
    await tap("Play Light Loop");
    await tap("Play");
    for (const step of "uuurrrrdddlllurr") await tap("Move " + ({u:"up",r:"right",d:"down",l:"left"})[step]);
    await button("Play again").waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("ekza.arcade.v1.circuit")), "16");
    await tap("All games");
    await tap("Play Petal Pop");
    await tap("Play");
    await page.waitForTimeout(500);
    const box = await page.locator(".arc-viewport").boundingBox();
    for (const [x,y] of [[.21,.33],[.5,.54],[.79,.54],[.5,.75]]) {
      await page.touchscreen.tap(box.x+x*box.width,box.y+y*box.height);
    }
    await button("Play again").waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("ekza.arcade.v1.bloom")), "4");
    await tap(run);
    await button("Portal map").waitFor();
    await page.setViewportSize({width:812,height:358});
    for (const [where,name] of [
      ["Orbit Isles","Light Loop"],["Fablewood","Glow Echo"],["Sun Vault","Sun Vault"],
      ["Computronium","Starfall"],["Servers","Rush Post"],["Petal Pop","Petal Pop"],
      ["Sky Trail","Tide Hop"],["Sunset Rise","Solar Dash"],["Ice Run","Ice Drift"]
    ]) {
      await visit(where);
      if (where === name) {
        assert.equal(await button("Play "+name).count(), 0);
        await tap("Enter "+name);
      } else await tap("Play "+name);
      await tap("Play");
      await tap("Pause game");
      await tap("Resume");
      await tap("Restart game");
      await button("Pause game").waitFor();
      assert.equal(await page.locator("canvas").count(),1);
      await tap(run);
      await button("Portal map").waitFor();
    }
    console.log("PASS nine independent portal games, two touch wins, pause, replay, records and returns");
    assert.equal(await page.locator("canvas").count(), 1);
    assert.equal(await page.evaluate(() => localStorage.getItem("ekza.trail.v1.1")), null);
    assert.equal(hallAssets.length, 2);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log("PASS map, standalone game, invitations, room handoff, one cached hall, no draft or room writes");
  } catch (error) {
    console.error(page.url(), (await page.locator("body").innerText()).slice(0, 300), errors);
    throw error;
  } finally { await browser.close(); }
});
