import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { test } from "node:test";
import { createGateway } from "../characters/gateway.mjs";

// Exercise the actual HTTP boundary without SQLite, a persistent profile or a model.
async function fixture(t, { nodes = [], ollamaFetch, guide, residents } = {}) {
  const studio = {
    async handle(user, path) {
      if (path === "/state") return { me: { id: user } };
      if (path === "/profile") return { user };
      throw new Error("private storage details");
    },
  };
  const pool = {
    nodes: () => nodes,
    disconnect() {},
    async handle(path, body) {
      return { path, operator: body.nodeId };
    },
  };
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const origin = "http://127.0.0.1:" + server.address().port;
  const gateway = createGateway({ studio, pool, origin, roomsEnabled: true, ollamaFetch, guide, residents });
  server.on("request", (req, res) => gateway.middleware(req, res, () => res.writeHead(404).end()));

  async function send(path, expected, { cookie, key, body = {}, headers, method = "POST" } = {}) {
    const worker = path.startsWith("/worker/");
    const response = await fetch(origin + (worker ? "" : "/api/characters") + path, {
      method, redirect: "error", signal: AbortSignal.timeout(5_000),
      headers: {
        "Content-Type": "application/json",
        ...(!worker && { Origin: origin }),
        ...(cookie && { Cookie: cookie }),
        ...(key && { Authorization: "Bearer " + key }),
        ...headers,
      },
      body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    assert.equal(response.status, expected, `${path} returned HTTP ${response.status}`);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(response.headers.get("content-type"), /^application\/json/);
    const data = await response.json();
    if (expected >= 400) assert.equal(typeof data.error, "string");
    const setCookie = response.headers.get("set-cookie");
    return { data, setCookie, cookie: setCookie?.split(";")[0] };
  }
  return { origin, send };
}

test("studio sessions survive cookie replay and ignore identities supplied by players", async t => {
  const { send } = await fixture(t);
  const a = await send("/state", 200);
  const b = await send("/state", 200);
  assert.match(a.cookie, /^ekza_characters_\d+=[0-9a-f]{64}$/);
  assert.match(a.setCookie, /HttpOnly/);
  assert.match(a.setCookie, /SameSite=Strict/);
  assert.match(a.setCookie, /Path=\/api\/characters/);
  assert.equal(a.data.paired, false);
  assert.equal(a.data.roomsEnabled, true);
  assert.notEqual(a.data.me.id, b.data.me.id);
  assert.ok(!JSON.stringify(a.data).includes(a.cookie.split("=")[1]));

  const replay = await send("/state", 200, { cookie: "other=1; " + a.cookie });
  assert.equal(replay.setCookie, null);
  assert.deepEqual(replay.data, a.data);
  const body = { user: a.data.me.id, playerId: a.data.me.id, ownerId: a.data.me.id };
  await send("/profile", 401, { body });
  await send("/profile", 401, { body, cookie: a.cookie.replace(/=.*/, "=invalid") });
  const update = await send("/profile", 200, { body, cookie: b.cookie });
  assert.equal(update.data.user, b.data.me.id);
  const publicId = a.cookie.replace(/=.*/, "=" + a.data.me.id);
  const forged = await send("/state", 200, { cookie: publicId });
  assert.notEqual(forged.data.me.id, a.data.me.id);
});

test("operator pairing binds the authenticated identity and revokes old keys on rotate and unpair", async t => {
  const { send, origin } = await fixture(t);
  const { cookie, data: { me } } = await send("/state", 200);
  const other = await send("/state", 200);
  const body = { nodeId: other.data.me.id };
  await send("/pair", 401, { body });
  await send("/worker/poll", 401, { cookie, body });
  await send("/worker/result", 401, { key: "unknown", body });
  const first = (await send("/pair", 200, { cookie, body })).data.key;
  assert.match(first, /^[a-f0-9]{64}$/);
  const state = (await send("/state", 200, { cookie })).data;
  assert.equal(state.paired, true);
  assert.ok(!JSON.stringify(state).includes(first));
  assert.equal((await send("/state", 200, { cookie: other.cookie })).data.paired, false);
  await send("/worker/poll", 403, { key: first, headers: { Origin: origin } });
  for (const path of ["/worker/poll", "/worker/result"]) {
    const { data } = await send(path, 200, { key: first, body });
    assert.deepEqual(data, { path, operator: me.id });
  }
  const next = (await send("/pair", 200, { cookie })).data.key;
  assert.notEqual(first, next);
  await send("/worker/poll", 401, { key: first });
  await send("/worker/result", 401, { key: first });
  await send("/unpair", 200, { cookie: other.cookie, body: { nodeId: me.id } });
  await send("/worker/poll", 200, { key: next });
  await send("/unpair", 200, { cookie });
  assert.equal((await send("/state", 200, { cookie })).data.paired, false);
  await send("/worker/poll", 401, { key: next });
  await send("/worker/result", 401, { key: next });
});

test("requests must use the exact studio host and browser origin", async t => {
  const { send, origin } = await fixture(t);
  for (const Origin of ["null", "https://example.invalid", origin + ".invalid"]) {
    await send("/state", 403, { headers: { Origin } });
  }
  // Fetch implementations may overwrite Host. Connect to loopback with an
  // explicit Host header to exercise the server's own check independently.
  for (const headers of [{ Host: "example.invalid", Origin: origin }, {}]) {
    const req = request(origin + "/api/characters/state", {
      method: "POST", headers: { "Content-Type": "application/json", ...headers },
    });
    req.end("{}");
    const [res] = await once(req, "response");
    res.resume();
    assert.equal(res.statusCode, 403);
    assert.equal(res.headers["set-cookie"], undefined);
  }
});

test("gateway limits JSON by bytes, rejects malformed payloads and keeps internal errors private", async t => {
  const { send } = await fixture(t);
  await send("/state", 415, { method: "GET" });
  await send("/state", 415, { headers: { "Content-Type": "text/plain" } });
  for (const body of ["{", "null", "[]", "false", "42", '"hello"']) {
    await send("/state", 400, { body });
  }
  const limit = 16_384;
  const name = "a".repeat(limit - Buffer.byteLength(JSON.stringify({ name: "" })));
  const { cookie } = await send("/state", 200, { body: { name } });
  await send("/state", 413, { body: { name: name + "b" } });
  await send("/state", 413, { body: { name: "猫".repeat(6_000) } });
  const { data } = await send("/unexpected", 500, { cookie });
  assert.doesNotMatch(data.error, /private storage details/);
});

test("the 40 action budget applies to one session and leaves state readable", async t => {
  const { send } = await fixture(t);
  const { cookie } = await send("/state", 200);
  for (let i = 0; i < 40; i++) await send("/profile", 200, { cookie });
  await send("/profile", 429, { cookie });
  await send("/pair", 429, { cookie });
  await send("/state", 200, { cookie });
  const other = await send("/state", 200);
  await send("/profile", 200, { cookie: other.cookie });
});

test("metrics expose only aggregate counts, without sessions or probing unrelated operators", async t => {
  const nodes = [];
  let probes = 0;
  const { send } = await fixture(t, { nodes, ollamaFetch: () => { probes++; } });
  const empty = { nodes: 0, gpu: 0, officialGpu: 0, busy: 0, waiting: 0, cooling: 0, unreported: 0 };
  const first = await send("/metrics", 200);
  assert.equal(first.setCookie, null);
  assert.deepEqual(first.data, empty);
  nodes.push({ id: "another-host", name: "local-operator", model: "gemma3:4b", busy: true });
  const spoof = await send("/metrics", 200, { body: { nodeId: "local-operator" } });
  assert.deepEqual(spoof.data, { ...empty, nodes: 1, busy: 1, unreported: 1 });
  assert.equal(probes, 0);
});

test("metrics distinguish local VRAM from unknown readings and ignore probe addresses from clients", async t => {
  const model = "gemma3:4b";
  const nodes = [
    { id: "local-operator", name: "Private host", model, busy: false },
    { id: "other", name: "Another host", model, busy: true },
  ];
  const calls = [];
  let response;
  const { send } = await fixture(t, {
    nodes,
    ollamaFetch: async (url, options) => {
      calls.push({ url, options });
      if (!response) throw new Error("offline");
      return response;
    },
  });
  await send("/metrics", 403, { headers: { Origin: "https://example.invalid" } });
  await send("/metrics", 415, { method: "GET" });
  assert.equal(calls.length, 0);

  const expected = { nodes: 2, gpu: 1, officialGpu: 0, busy: 1, waiting: 0, cooling: 0, unreported: 1 };
  response = Response.json({ models: [{ model, size_vram: 1024 }] });
  const gpu = await send("/metrics", 200, { body: { url: "https://example.invalid", model: "other" } });
  assert.deepEqual(gpu.data, expected);
  assert.equal(gpu.setCookie, null);
  assert.equal(calls[0].url, "http://127.0.0.1:11434/api/ps");
  assert.equal(calls[0].options.redirect, "error");
  assert.ok(calls[0].options.signal instanceof AbortSignal);
  assert.equal(calls[0].options.headers, undefined);

  response = Response.json({ models: [{ name: model, size_vram: 0 }] });
  assert.deepEqual((await send("/metrics", 200)).data, { ...expected, gpu: 0 });
  for (response of [
    undefined,
    new Response("unavailable", { status: 503 }),
    new Response("bad json"),
    Response.json({ models: [] }),
    Response.json({ models: [{ model: "different", size_vram: 1024 }] }),
    Response.json({ models: [{ model, size_vram: "missing" }] }),
  ]) {
    assert.deepEqual((await send("/metrics", 200)).data, { ...expected, gpu: 0, unreported: 2 });
  }
});


test("guide routes use an isolated browser identity and require a configured hall", async t => {
  const offline = await fixture(t);
  await offline.send("/guide/history", 404);
  const { send } = await fixture(t, { guide: { handle: (id, path) => ({ id, path }) } });
  const a = await send("/guide/ticket", 200);
  const user = await send("/state", 200, { cookie: a.cookie });
  assert.notEqual(a.data.id, user.data.me.id);
  const b = await send("/guide/history", 200, { body: { owner: a.data.id } });
  assert.notEqual(a.data.id, b.data.id);
  const clear = await send("/guide/forget", 200, { cookie: a.cookie, body: { owner: b.data.id } });
  assert.equal(clear.data.id, a.data.id);
  assert.equal(clear.data.path, "/guide/forget");
  await send("/guide/history", 403, { cookie: a.cookie, headers: { Origin: "null" } });
});

test("hall discovery remains anonymous while workshop writes and chats use the studio identity", async t => {
  const offline = await fixture(t);
  await offline.send("/resident/list", 404);
  await offline.send("/resident/world", 404);
  const residents = { handle: (user, path) => ({ user, path }) };
  const { send } = await fixture(t, { residents });
  const list = await send("/resident/list", 200);
  assert.equal(list.cookie, undefined);
  assert.equal(list.data.user, null);
  const world = await send("/resident/world", 200, { body: { user:"guest", now:123 } });
  assert.equal(world.cookie, undefined);
  assert.equal(world.data.user, null);
  await send("/resident/diary", 401);
  await send("/resident/send", 401);
  await send("/resident/talk", 401);
  await send("/resident/state", 403, { headers:{Origin:"null"} });
  const author = await send("/resident/state", 200);
  const { data:state } = await send("/state", 200, { cookie:author.cookie });
  assert.equal(author.data.user, state.me.id);
  const { cookie, data:guest } = await send("/resident/history", 200);
  assert.notEqual(guest.user, author.data.user);
  const { data:reply } = await send("/resident/talk", 200, { cookie, body:{user:author.data.user} });
  assert.equal(reply.user,guest.user);
  assert.equal(reply.path,"/resident/talk");
  await send("/resident/talk", 403, { cookie, headers:{Origin:"https://other.invalid"} });
});
