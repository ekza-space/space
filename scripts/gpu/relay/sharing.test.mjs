import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WS from "ws";
import { registry, role } from "./registry.mjs";
import { relay, prefix, digest } from "./relay.mjs";
import { generateKey, publicName, channel } from "./channel.mjs";
import { pair } from "./pair.mjs";
import { connect } from "./host.mjs";
import { MODEL } from "../../teachers/model.mjs";

test("approval needs two parties, expires once and persists without restoring a revoked legacy device", (t) => {
  let clock = 0;
  const dir = mkdtempSync(join(tmpdir(), "ekza-test-"));
  const file = join(dir, "registry.sqlite");
  const user = { id: "a", username: "alice" },
    other = { id: "b", username: "bob" };
  const legacy = {
    id: "old",
    owner: "a",
    label: "GPU",
    model: MODEL,
    publicKey: publicName(generateKey()),
    secretHash: digest("one"),
  };
  const config = { file, devices: [legacy], now: () => clock };
  let db = registry(config);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true });
  });
  const ws = { readyState: 1, send() {} };
  const candidate = { ...legacy, publicKey: publicName(generateKey()), secretHash: digest("two") };
  const stale = db.begin(candidate, ws);
  assert.throws(() => stale.confirm());
  clock += 300000;
  assert.throws(() => db.manage("pair", user, { code: stale.code, mode: "friends" }));
  const p = db.begin(candidate, ws);
  const request = { code: p.code, mode: "friends", owner: "b" };
  const { id } = db.manage("pair", user, request);
  assert.throws(() => db.manage("pair", other, request));
  assert.equal(db.entries.length, 1);
  p.confirm();
  assert.throws(() => p.confirm());
  assert.equal(db.entries[1].owner, "a");
  const invite = db.manage("invite", user, { id });
  clock += 300000;
  assert.throws(() => db.manage("accept", other, invite));
  db.manage("accept", other, db.manage("invite", user, { id }));
  db.manage("unlink", user, { id: "old" });
  db.close();
  db = registry(config);
  assert.equal(db.entries.length, 1);
  assert.equal(db.entries[0].id, id);
  assert.equal(role(db.entries[0], "b", {}), undefined);
  assert.equal(role(db.entries[0], "b", { supportsSharing: true }), "guest");
  db.manage("access", user, { id, mode: "private" });
  assert.deepEqual(db.entries[0].friends, []);
});

test(
  "real sockets bind the machine to its account, isolate guest messages and revoke open channels and tickets",
  { timeout: 12000 },
  async (t) => {
    const origin = "https://kepos.ekza.io";
    const app = relay({
      identity: async (req) =>
        ["alice", "bob", "eve"].includes(req.headers.cookie)
          ? { id: req.headers.cookie, username: req.headers.cookie }
          : null,
    });
    const received = [];
    const backend = createServer(async (req, res) => {
      let data = "";
      for await (const chunk of req) data += chunk;
      received.push({ path: req.url, data: JSON.parse(data) });
      res.end('{"meter":{"watts":12}}\n{"text":"ok"}\n{"id":"temporary","energy":{"watts":15}}\n');
    });
    const serve = async (server) => {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      return "http://127.0.0.1:" + server.address().port;
    };
    const endpoint = await serve(backend),
      base = (await serve(app)) + prefix,
      url = base.replace("http", "ws") + "socket";
    t.after(() => {
      app.close();
      backend.close();
    });
    const post = async (cookie, action, data = {}, site = origin) =>
      fetch(base + action, {
        method: "POST",
        headers: { cookie, origin: site, "content-type": "application/json" },
        body: JSON.stringify(data),
      });
    const ok = async (...args) => {
      const res = await post(...args);
      assert.equal(res.status, 200);
      return res.json();
    };
    const shown = Promise.withResolvers();
    let saved;
    const pairing = pair({
      label: "GPU 2",
      url,
      display: shown.resolve,
      approve: async (user, mode) => user === "alice" && mode === "private",
      save: (record) => (saved = record),
    });
    const code = await shown.promise;
    const request = { code, mode: "private", owner: "eve" };
    assert.equal((await post("bad", "pair", request)).status, 401);
    assert.equal((await post("alice", "pair", request, "https://ekza.io")).status, 403);
    const { id } = await ok("alice", "pair", request);
    assert.equal(await pairing, id);
    assert.equal((await post("eve", "pair", request)).status, 404);
    const started = Promise.withResolvers();
    const host = connect({
      url,
      secret: saved.secret,
      keys: { secretKey: Buffer.from(saved.key, "hex") },
      // Guest traffic must reach the isolated adapter, never the owner's.
      endpoint: endpoint + "/owner",
      guestEndpoint: async () => endpoint,
      token: "private",
      origin,
      ready: started.resolve,
      closed() {},
    });
    t.after(() => host.close());
    await started.promise;
    assert.equal((await ok("alice", "devices")).devices[0].mode, "private");
    assert.deepEqual((await ok("bob", "devices")).shared, []);
    assert.equal((await post("bob", "access", { id, mode: "community" })).status, 404);
    assert.equal((await post("alice", "access", { id, mode: "other" })).status, 400);
    const browser = generateKey(),
      ticket = { id, key: publicName(browser) };
    assert.equal((await post("bob", "ticket", ticket)).status, 404);
    await ok("alice", "access", { id, mode: "friends" });
    const invite = await ok("alice", "invite", { id });
    await ok("bob", "accept", invite);
    assert.equal((await post("eve", "accept", invite)).status, 404);
    assert.equal((await ok("bob", "devices")).shared[0].id, id);
    assert.equal((await post("eve", "ticket", ticket)).status, 404);
    async function joinTicket(value) {
      const ws = new WS(url, { origin });
      t.after(() => ws.terminate());
      await once(ws, "open");
      ws.send(JSON.stringify(value));
      return ws;
    }
    const socket = await joinTicket(await ok("bob", "ticket", ticket));
    const handshake = JSON.parse((await once(socket, "message"))[0]);
    const box = channel(browser, handshake.key, handshake.id);
    const read = async () => box.open(new Uint8Array((await once(socket, "message"))[0]));
    let seq = 0;
    for (const path of [
      "/send",
      "/read",
      "/voice",
      "/voice/status",
      "/sessions",
      "/catalog",
      "/tree/export",
      "/tree/import",
      "/delete",
      "/memory",
      "/theme",
    ]) {
      socket.send(box.seal({ seq: ++seq, path, body: "{}", role: "owner" }));
      assert.equal((await read()).error, 403);
    }
    assert.deepEqual(received, []);
    const replies = [];
    const finished = new Promise((resolve) =>
      socket.on("message", (buf) => {
        const msg = box.open(new Uint8Array(buf));
        replies.push(msg);
        if (msg.done) resolve();
      }),
    );
    socket.send(
      box.seal({
        seq: ++seq,
        path: "/temporary",
        body: JSON.stringify({
          turns: [],
          question: "Hello",
          id: "private",
          model: "other",
          allowMultiple: true,
        }),
      }),
    );
    await finished;
    assert.equal(received[0].data.id, undefined);
    assert.equal(received[0].data.model, "ollama:" + MODEL);
    assert.equal(received[0].path, "/temporary");
    assert.equal(replies.map((r) => r.text).join(""), '{"text":"ok"}\n{"id":"temporary"}\n');
    const pending = await ok("bob", "ticket", ticket);
    const closed = once(socket, "close");
    await ok("alice", "removeFriend", { id, friend: "bob" });
    await closed;
    const expired = await joinTicket(pending);
    await once(expired, "close");
    assert.equal((await post("bob", "ticket", ticket)).status, 404);
    await ok("alice", "access", { id, mode: "community" });
    const community = await ok("eve", "devices");
    assert.equal(community.shared[0].mode, "community");
    assert.equal(community.shared[0].owner, undefined);
    assert.equal(community.shared[0].secretHash, undefined);
    await ok("eve", "ticket", ticket);
    await ok("alice", "access", { id, mode: "private" });
    assert.equal((await post("eve", "ticket", ticket)).status, 404);
    assert.equal((await post("eve", "unlink", { id })).status, 404);
    await ok("alice", "unlink", { id });
    assert.deepEqual((await ok("alice", "devices")).devices, []);
  },
);
