import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import WS from "ws";
import { relay, prefix, digest } from "./relay.mjs";
import { channel, generateKey, publicName } from "./channel.mjs";
import { connect } from "./host.mjs";

test("private frames reject corruption, reflection, replay and other connections", () => {
  const a = generateKey(),
    b = generateKey();
  const sender = channel(a, publicName(b), "one");
  const reader = channel(b, publicName(a), "one", true);
  const frame = sender.seal({ text: "example" });
  assert.throws(() => sender.open(frame));
  assert.throws(() => channel(b, publicName(a), "two", true).open(frame));
  const edited = frame.slice();
  edited[edited.length - 1] ^= 1;
  assert.throws(() => reader.open(edited));
  assert.equal(reader.open(frame).text, "example");
  assert.throws(() => reader.open(frame));
});

test("verified account sees only owned online GPU, single-use tickets and bounded local routes", async (t) => {
  const keys = generateKey(),
    secret = "fixture";
  const device = {
    id: "a",
    label: "GPU",
    owner: "me",
    publicKey: publicName(keys),
    secretHash: digest(secret),
  };
  const users = ["me", "other"];
  const app = relay({
    devices: [device],
    identity: async (req) =>
      users.includes(req.headers.cookie) ? { id: req.headers.cookie, username: "test" } : null,
  });
  const backend = createServer((req, res) => {
    assert.equal(req.headers["x-session"], "local");
    assert.equal(req.headers.cookie, undefined);
    res.end("hello");
  });
  const serve = async (server) => {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return "http://127.0.0.1:" + server.address().port;
  };
  const endpoint = await serve(backend),
    base = (await serve(app)) + prefix,
    url = base.replace("http", "ws") + "socket";
  const origin = "https://kepos.ekza.io";
  const post = (path, cookie = "me", data = {}, site = origin) =>
    fetch(base + path, {
      method: "POST",
      headers: { origin: site, cookie, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  let ready;
  const started = new Promise((resolve) => {
    ready = resolve;
  });
  const whisper = async (body) => ({
    status: 200,
    text: JSON.parse(body).pcm === "fixture" ? "hello voice" : "invalid",
  });
  const host = connect({ whisper, url, secret, keys, token: "local", origin, endpoint, ready, closed() {} });
  t.after(() => {
    host.close();
    app.close();
    backend.close();
  });
  await Promise.race([
    started,
    new Promise((_, reject) => setTimeout(() => reject(Error("connect")), 4000).unref()),
  ]);
  assert.equal((await post("devices", "unverified")).status, 401);
  assert.equal((await post("devices", "me", {}, "https://unknown.example")).status, 403);
  assert.equal((await post("login")).status, 403);
  assert.deepEqual((await (await post("devices", "other")).json()).devices, []);
  const list = await (await post("devices")).json();
  assert.deepEqual(list.devices, [
    { id: "a", label: "GPU", online: true, mode: "private", friends: [], upgrade: false },
  ]);
  const browser = generateKey();
  const selection = { id: "a", key: publicName(browser) };
  assert.equal((await post("ticket", "other", selection)).status, 404);
  const ticket = await (await post("ticket", "me", selection)).text();
  async function join() {
    const ws = new WS(url, { origin });
    await once(ws, "open");
    ws.send(ticket);
    return ws;
  }
  const ws = await join();
  t.after(() => ws.terminate());
  const { key, id } = JSON.parse((await once(ws, "message"))[0]);
  const other = await join();
  await once(other, "close");
  const box = channel(browser, key, id);
  ws.send(box.seal({ seq: 1, path: "/load", body: "{}" }));
  assert.equal(box.open(new Uint8Array((await once(ws, "message"))[0])).error, 403);
  async function query(seq, path, body = "{}") {
    const messages = [];
    await new Promise((resolve) => {
      const receive = (b) => {
        const msg = box.open(new Uint8Array(b));
        assert.equal(msg.seq, seq);
        messages.push(msg);
        if (msg.done) {
          ws.off("message", receive);
          resolve();
        }
      };
      ws.on("message", receive);
      ws.send(box.seal({ seq, path, body }));
    });
    return messages.map((m) => m.text).join("");
  }
  assert.equal(await query(2, "/catalog"), "hello");
  assert.deepEqual(JSON.parse(await query(3, "/voice/status")), { status: 200, available: true });
  assert.deepEqual(JSON.parse(await query(4, "/voice", JSON.stringify({ pcm: "fixture" }))), {
    status: 200,
    text: "hello voice",
  });
  const closed = once(ws, "close");
  await post("logout", "me", {}, "https://www.ekza.io");
  await closed;
});
