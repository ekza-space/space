// Real room saves with two React editors. Nothing here talks to a live wallet,
// RPC or website. The server fixture trusts the two in-memory keys only.
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "vite";
import { io } from "socket.io-client";
import bs58 from "bs58";
import { withRoomServer } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const wallets = Array.from({ length: 2 }, () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const address = bs58.encode(Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url"));
  return { address, privateKey };
});

async function prepareClient(outDir, url) {
  process.env.VITE_SOCKET_URL = url;
  const bundle = await build({
    build: { outDir, copyPublicDir: false, rollupOptions: { input: "scripts/testing/editor.jsx" } },
    logLevel: "error",
  });
  const entry = bundle.output.find(item => item.isEntry && item.facadeModuleId.endsWith("/editor.jsx"));
  assert.ok(entry);
  await writeFile(join(outDir, "editor.html"),
    '<div id="app"></div><script type="module" src="/' + entry.fileName + '"></script>');
}

async function editor(context, url, wallet, errors) {
  const page = await context.newPage();
  await page.addInitScript(address => { window.testAddress = address; }, wallet.address);
  await page.exposeFunction("signNonce", data => {
    const nonce = Buffer.from(data);
    assert.match(nonce.toString(), /^ekza-space:auth:[1-9A-HJ-NP-Za-km-z]{24,33}$/);
    return [...sign(null, nonce, wallet.privateKey)];
  });
  page.on("console", message => {
    if (["error", "warning"].includes(message.type())) console.log(message.text().slice(0,160));
  });
  page.on("pageerror", e => errors.push(e.message));
  const writes = [];
  let dropNextState = false;
  let dropNextChatAck = false;
  await page.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
    const server = socket.connectToServer();
    function transmit(to, data) {
      setTimeout(() => to.send(data), 150);
    }
    socket.onMessage(data => {
      if (typeof data === "string" && data.startsWith('42["room program update"')) {
        writes.push(JSON.parse(data.slice(2))[1]);
      }
      transmit(server, data);
    });
    server.onMessage(data => {
      if (dropNextState && typeof data === "string" && data.startsWith('42["room program state"')) {
        dropNextState = false;
        return;
      }
      if (dropNextChatAck && typeof data === "string" && data.startsWith("43") && data.includes('"messageId"')) {
        dropNextChatAck = false;
        return;
      }
      transmit(socket, data);
    });
  });
  await page.goto(url + "/editor.html", { waitUntil: "domcontentloaded" });
  const wait = async (expected) => {
    try {
      await page.waitForFunction(want => window.editor && Object.entries(want)
        .every(([key, value]) => window.editor[key] === value), expected, { timeout: 8_000 });
    } catch (e) {
      console.error("Expected", expected, "got", await page.evaluate(() => window.editor), errors);
      throw e;
    }
  };
  return {
    page, wait, writes,
    loseChatAck: () => { dropNextChatAck = true; },
    loseAck: () => { dropNextState = true; },
    saved: (revision, x) => wait({ allowed: true, status: "saved", count: 200, revision, x }),
    act: (method, arg) => page.evaluate(([name, x]) => { window.editor[name](x); }, [method, arg]),
  };
}

async function exercise(a, b, path) {
  const both = (revision, x) => Promise.all([a.saved(revision, x), b.saved(revision, x)]);
  await both(1, 0);
  assert.equal(a.writes.length + b.writes.length, 0);
  await a.act("begin");
  await a.wait({ dragging: true });
  await a.page.evaluate(async () => {
    const start = performance.now();
    while (performance.now() - start < 10_000) {
      window.editor.preview((performance.now() - start) / 100);
      await new Promise(resolve => setTimeout(resolve, 16));
    }
    window.editor.preview(101);
  });
  assert.equal(a.writes.length, 0);
  await a.act("finish");
  await both(2, 101);
  assert.equal(a.writes.length, 1);
  assert.equal(a.writes[0].state.objects.length, 200);
  await a.act("undo");
  await both(3, 0);
  await a.act("redo");
  await both(4, 101);
  console.log("PASS two authenticated editors, 200 objects, 300 ms RTT, 10 s drag, one write, undo and redo");

  // Commit two changes from revision 4. The winner depends on arrival order.
  await delay(600);
  await Promise.all([a.act("edit", 102), b.act("edit", 103)]);
  await Promise.all([a.wait({ revision: 5 }), b.wait({ revision: 5 })]);
  const first = await a.page.evaluate(() => window.editor.status);
  const [winner, other, won, draft] = first === "saved" ? [a, b, 102, 103] : [b, a, 103, 102];
  await winner.saved(5, won);
  await other.wait({ status: "stale_revision", revision: 5, x: draft });
  assert.equal(a.writes.length + b.writes.length, 5);
  await other.page.getByRole("button", { name: "Discard my edits" }).click();
  await both(5, won);

  // Staged local work must survive another author's update and network loss.
  await other.act("begin");
  await other.wait({ dragging: true });
  await other.act("preview", 104);
  await winner.act("edit", 105);
  await winner.saved(6, 105);
  await other.wait({ revision: 6 });
  await other.act("finish");
  await other.wait({ status: "stale_revision", x: 104 });
  await other.page.getByRole("button", { name: "Replace server version" }).click();
  await both(7, 104);
  console.log("PASS simultaneous writes, discard conflict, keep unsaved drag and explicitly replace");

  // Disconnect after persistence but before the delayed acknowledgement.
  await delay(600);
  other.loseAck();
  await other.act("edit", 106);
  await other.wait({ status: "saving" });
  await winner.saved(8, 106);
  await other.act("disconnect");
  await other.wait({ room: "offline", x: 106, allowed: false });
  const before = other.writes.length;
  await other.act("reconnect");
  await other.wait({ revision: 8, allowed: true, x: 106 });
  await other.page.getByRole("button", { name: "Discard my edits" }).click();
  await both(8, 106);
  assert.equal(other.writes.length, before);
  await other.act("begin");
  await other.wait({ dragging: true });
  await winner.act("edit", 107);
  await winner.saved(9, 107);
  await other.wait({ revision: 9 });
  await other.act("finish");
  await both(9, 107);
  assert.equal(other.writes.length, before);
  const data = JSON.parse(await readFile(path, "utf8"));
  assert.equal(data.revision, 9);
  assert.equal(data.state.objects.length, 200);
  assert.deepEqual(data.state.objects[0].position, [107, 1, 0]);
  console.log("PASS interrupted acknowledgement, renewed wallet session, no duplicate write, empty gesture, durable revision 9");
}

// Profile React only. The two editor pages also emit poses, so the total
// population (including the browser clients) is exactly 10 and then 20.
async function profileMotion(editors, url) {
  const guests = [];
  try {
    for (const total of [10, 20]) {
      while (guests.length < total - editors.length) {
        const name = "Guest" + guests.length;
        const socket = io(url, { forceNew: true, transports: ["websocket"], extraHeaders: { Origin: url } });
        socket.on("connect", () => {
          socket.emit("set user data", { nickname: name, avatar: "" });
          socket.emit("join-space", "1");
        });
        guests.push(socket);
      }
      await Promise.all(editors.map(e => e.wait({ peers: total - 1 })));
      const sample = async () => Promise.all(editors.map(e => e.page.evaluate(() => window.commits)));
      await delay(400);
      const before = await sample();
      assert.ok(before.every(n => n > 0), "React profiling must be enabled");
      for (let x = 1; x <= 15; x++) {
        for (const socket of guests) socket.emit("move", { position: [x, 1, 0], rotation: 0 });
        await Promise.all(editors.map(e => e.act("move", x)));
        await delay(55);
      }
      await Promise.all(editors.map(e => e.page.waitForFunction(count => {
        const positions = window.editor.positions();
        return positions.length === count && positions.every(x => x === 15);
      }, total - 1, { timeout: 5_000 })));
      assert.deepEqual(await sample(), before, "motion triggered a React commit");
      console.log("PASS React Profiler", total, "moving players, no editor or chat commits");
    }
  } finally {
    for (const socket of guests) socket.disconnect();
  }
}

async function exerciseChat(a, b) {
  const input = a.page.getByRole("textbox");
  const send = a.page.getByRole("button", { name: "Send", exact: true });
  const invalid = await a.page.evaluate(() => window.editor.wrongRoom());
  assert.deepEqual(invalid, { ok: false, error: "wrong_room" });
  let delivered = 0;
  for (let i = 0; i < 10; i++) {
    const text = "Message " + i;
    await input.fill(text);
    await send.click();
    await a.wait({ sending: true, input: text });
    await a.wait({ sending: false });
    if (await a.page.evaluate(() => window.editor.failure)) break;
    await a.wait({ input: "" });
    delivered++;
  }
  assert.ok(delivered >= 5 && delivered < 10);
  await a.page.getByText(/Sending too quickly/).waitFor({ timeout: 5_000 });
  assert.equal(await input.inputValue(), "Message " + delivered);
  const log = editor => editor.page.evaluate(() => window.editor.messages);
  const received = await log(b);
  assert.equal(received.length, delivered);
  assert.ok(received.every(({ id, text }, i) => /^[0-9a-f]{32}$/.test(id) && text === "Message " + i));
  assert.equal(new Set(received.map(e => e.id)).size, delivered);
  assert.deepEqual(await log(a), received);
  await delay(2100);
  assert.equal((await log(b)).length, delivered, "never automatically replay rejected messages");
  await send.click();
  await a.wait({ input: "", sending: false, failure: "" });
  await b.page.waitForFunction(n => window.editor.messages.length === n, delivered + 1);
  assert.deepEqual(await log(a), await log(b));
  console.log("PASS chat room binding, message IDs, rate limit, retained draft and explicit retry");

  // Suppress only the acknowledgement. The sender sees their own echo and
  // must never blindly replay a possibly delivered message on timeout.
  b.loseChatAck();
  const text = "Receipt lost";
  await b.page.getByRole("textbox").fill(text);
  await b.page.getByRole("button", { name: "Send", exact: true }).click();
  await b.wait({ sending: true, input: text });
  await b.page.getByText(/Delivery unconfirmed/).waitFor({ timeout: 12_000 });
  await b.wait({ sending: false, input: text });
  for (const editor of [a, b]) {
    assert.equal((await log(editor)).filter(e => e.text === text).length, 1);
  }
  console.log("PASS missing chat acknowledgement, retained input and no automatic duplicate");
}

async function exerciseRoomChanges(a, b, dir) {
  const writes = a.writes.length;
  await a.act("disconnect");
  await a.wait({ room: "offline", allowed: false });
  // Exercise a restored, unacknowledged local change without a server write.
  await a.act("edit", 201);
  await a.wait({ x: 201, canUndo: true });
  await a.act("go", "2");
  await a.wait({ roomId: "2", canUndo: false, allowed: false });
  await a.act("reconnect");
  await a.wait({ roomId: "2", version: 1, status: "saved", allowed: true, x: -9, revision: 42, count: 1 });
  assert.equal(a.writes.length, writes);
  await a.act("edit", -10);
  await a.wait({ status: "saved", revision: 43, x: -10, version: 1 });
  const file = async id => readFile(join(dir, "data/rooms/" + id + ".json"), "utf8");
  const legacy = JSON.parse(await file(2));
  assert.equal(legacy.state.version, 1);
  assert.equal(legacy.state.objects.length, 1);
  assert.equal(legacy.state.objects[0].position[0], -10);

  await a.act("go", "3");
  await a.wait({ roomId: "3", room: "failed", allowed: false, canUndo: false });
  assert.equal(await file(3), "{truncated");
  await a.act("go", "1");
  await a.wait({ roomId: "1", allowed: true, revision: 9, x: 201, version: 2, status: "stale_revision" });
  assert.equal(a.writes.length, writes + 1);
  assert.equal(a.writes.at(-1).roomId, "2");
  await a.page.getByRole("button", { name: "Discard my edits" }).click();
  await Promise.all([a.saved(9, 107), b.saved(9, 107)]);
  assert.equal(JSON.parse(await file(1)).revision, 9);
  console.log("PASS v1 and v2 switching, offline draft isolation, edit rights and undo reset");
}

async function exerciseLevel(a, b, dir) {
  const both = state => Promise.all([a.wait(state), b.wait(state)]);
  await Promise.all([a.act("go", "4"), b.act("go", "4")]);
  await both({ roomId: "4", allowed: true, levels: true, version: 1, count: 0, revision: 0, status: "saved" });
  const course = a.page.getByRole("button", { name: "Build starter course" });
  await course.click({ timeout: 5000 });
  const saved = { version: 3, count: 4, status: "saved", solids: 4 };
  await both({ ...saved, revision: 1, startId: "start", spawnX: 8 });
  assert.equal(await course.count(), 0, "must not replace existing objects");
  const select = a.page.getByLabel("Room objects");
  const behavior = a.page.getByLabel("Block behavior");
  await select.selectOption("finish");
  assert.equal(await behavior.inputValue(), "solid");
  await behavior.selectOption("spawn");
  await both({ ...saved, revision: 2, startId: "finish", spawnX: -8 });
  const x = a.page.getByLabel("Position X");
  const written = a.writes.length;
  await x.fill("100");
  await a.wait({ status: "invalid_state", solids: 0 });
  await a.page.getByText(/Keep the start flat/).waitFor({ timeout: 3000 });
  await delay(700);
  assert.equal(a.writes.length, written, "invalid spawn must stay local");
  await b.wait({ ...saved, revision: 2, spawnX: -8 });
  await x.fill("-10");
  await both({ ...saved, revision: 3, spawnX: -10 });
  await select.selectOption("start");
  assert.equal(await behavior.inputValue(), "solid");
  await behavior.selectOption("decor");
  await both({ ...saved, solids: 3, revision: 4 });
  await a.act("undo");
  await both({ ...saved, revision: 5 });
  const legacyResult = await b.page.evaluate(() => window.editor.legacySave());
  assert.equal(legacyResult, "invalid_state");
  const file = JSON.parse(await readFile(join(dir, "data/rooms/4.json"), "utf8"));
  assert.equal(file.revision, 5);
  assert.equal(file.state.version, 3);
  assert.equal(file.state.objects.filter(o => o.physics === "spawn").length, 1);
  assert.equal(file.state.objects.find(o => o.id === "start").physics, "solid");
  assert.equal(a.writes.at(-1).writerVersion, 3);
  await b.page.reload({ waitUntil: "domcontentloaded" });
  await b.wait({ roomId: "1", allowed: true });
  await b.act("go", "4");
  await both({ ...saved, roomId: "4", allowed: true, revision: 5, spawnX: -10 });
  console.log("PASS v3 builder, live start change, invalid draft, undo, legacy rejection and reload");
}

await withRoomServer(async ({ dir, url }) => {
  const path = join(dir, "data/rooms/1.json");
  await mkdir(join(dir, "data/rooms"), { recursive: true });
  const objects = Array.from({ length: 200 }, (_, i) => ({
    id: "p" + i, kind: "cube", label: "Platform", color: "#ffaaaa",
    position: [i, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
  }));
  await writeFile(path, JSON.stringify({ revision: 1, state: { version: 2, environmentId: "studio-grid", objects, updatedAt: 1 } }));
  await writeFile(join(dir, "data/rooms/2.json"), JSON.stringify({
    revision: 42, state: { version: 1, environmentId: "empty-space", updatedAt: 1,
      objects: [{ ...objects[0], position: [-9, 1, 0] }] },
  }));
  await writeFile(join(dir, "data/rooms/3.json"), "{truncated");
  const browser = await chromium.launch();
  const errors = [];
  try {
    await prepareClient(join(dir, "static"), url);
    await mkdir(join(dir, "static/experiences"), { recursive: true });
    await writeFile(join(dir, "static/experiences/catalog.json"),
      JSON.stringify({ version: 1, entries: [], revokedReleaseIds: [] }));
    const editors = await Promise.all(wallets.map(async wallet => {
      const context = await browser.newContext();
      await context.route("**/*", route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
      return editor(context, url, wallet, errors);
    }));
    await exercise(editors[0], editors[1], path);
    await profileMotion(editors, url);
    await exerciseChat(...editors);
    await exerciseRoomChanges(editors[0], editors[1], dir);
    await exerciseLevel(editors[0], editors[1], dir);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}, { moderators: wallets.map(wallet => wallet.address) });
