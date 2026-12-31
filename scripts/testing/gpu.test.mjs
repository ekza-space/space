import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { privateGpu, verifyLocal } from "../gpu/local.mjs";
import { createLocalModel } from "../characters/local-model.mjs";
import { gpu } from "../characters/guide-device.mjs";
import { personalAccess } from "../gpu/personal.mjs";
import { MODEL, BUILD } from "../teachers/model.mjs";

test("Tailscale owner, peer binding, single-use codes and expiration", async () => {
  const config = { ip: "100.77.1.1", host: "home.example.ts.net:8787", owner: 7 };
  let time = 0;
  const { access, issue } = personalAccess(config, {
    now: () => time,
    lookup: async (addr) => {
      const ip = addr.split(":")[0];
      const id = ip.endsWith(".5") ? 8 : 7;
      return {
        Node: {
          StableID: "node" + ip,
          User: id,
          Addresses: [ip + "/32"],
          Tags: ip.endsWith(".9") ? ["tag:device"] : [],
        },
        UserProfile: { ID: id },
      };
    },
  });
  const request = (suffix = 2, headers = {}) => ({
    socket: { localAddress: config.ip, remoteAddress: "100.77.1." + suffix, remotePort: 12345 },
    headers: { host: config.host, ...headers },
  });
  for (const bad of [
    request(5),
    request(9),
    request(2, { "x-forwarded-host": config.host }),
    request(2, { host: "other" }),
  ])
    assert.equal(await access.accepts(bad), false);
  const first = request();
  assert.equal(await access.accepts(first), true);
  const expired = issue();
  time += 300000;
  assert.equal(access.pair(expired, first).status, 403);
  const locked = issue();
  for (let i = 0; i < 5; i++) assert.equal(access.pair("bad", first).status, 403);
  assert.equal(access.pair(locked, first).status, 429);
  const valid = issue();
  const { token } = access.pair(valid, first);
  assert.ok(token);
  assert.equal(access.pair(valid, first).status, 403);
  const reconnect = request(2, { "x-session": token }),
    other = request(3, { "x-session": token });
  for (const r of [reconnect, other]) assert.equal(await access.accepts(r), true);
  assert.equal(access.authenticated(reconnect), true);
  assert.equal(access.authenticated(other), false);
  time += 12 * 3600_000;
  assert.equal(access.authenticated(reconnect), false);
});

test("private GPU streams only the approved local model and rejects partial responses", async (t) => {
  let digest = BUILD,
    remote = false,
    complete = true,
    calls = 0;
  const server = createServer(async (req, res) => {
    if (req.url === "/api/tags")
      return res.end(JSON.stringify({ models: [{ name: MODEL, digest, size: 42 }] }));
    if (req.url === "/api/show")
      return res.end(JSON.stringify({ capabilities: ["completion"], remote_host: remote ? "cloud" : null }));
    assert.equal(req.url, "/api/chat");
    calls++;
    let body = "";
    for await (const chunk of req) body += chunk;
    const data = JSON.parse(body);
    assert.equal(data.model, MODEL);
    assert.deepEqual(data.messages, [{ role: "user", content: "hello" }]);
    assert.equal(data.options.num_predict, 64);
    const frame = (content, done) =>
      JSON.stringify({ model: MODEL, message: { content }, done, eval_count: 2 }) + "\n";
    res.write(frame("Привет", false));
    res.end(complete ? frame("!", true) : "");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const gpu = privateGpu({ port: server.address().port });
  let answer = "";
  const ask = () =>
    gpu.generate([{ role: "user", content: "hello", images: ["ignored"] }], {
      maxTokens: 64,
      onText: (s) => (answer += s),
    });
  assert.equal((await ask()).tokens, 2);
  assert.equal(answer, "Привет!");
  complete = false;
  await assert.rejects(ask(), /Incomplete/);
  remote = true;
  await assert.rejects(ask(), /local text/);
  digest = "different";
  await assert.rejects(ask(), /approved/);
  assert.equal(calls, 2);
});

test("Kepos, Education, residents and the Guide check the same local build before sending text", async (t) => {
  const local = { name: MODEL, digest: BUILD, size: 42 };
  let tags = [local];
  let info = { capabilities: ["completion"] };
  const routes = new Set();
  const server = createServer((req, res) => {
    routes.add(req.url);
    if (req.url === "/api/tags") return res.end(JSON.stringify({ models: tags }));
    if (req.url === "/api/show") return res.end(JSON.stringify(info));
    res.writeHead(500).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const port = server.address().port;
  const config = { provider: "ollama", model: MODEL, baseURL: "http://127.0.0.1:" + port };
  const kepos = privateGpu({ port });
  const residents = createLocalModel(MODEL, fetch, port);
  const guide = gpu({ model: MODEL, digest: BUILD, port });
  const job = { model: MODEL, prompt: "private", system: "" };
  await verifyLocal(config);
  await kepos.check();
  await residents.checkLocal();
  for (const [rows, details] of [
    [[{ ...local, details: { remote_model: "hosted" } }], {}],
    [[local], { details: { parent_model: "model:cloud" } }],
    [[local], { cloud: true }],
    [[local], { capabilities: ["embedding"] }],
    [[{ ...local, digest: "b".repeat(64) }], {}],
    [[local, { ...local, digest: "b".repeat(64) }], {}],
  ]) {
    tags = rows;
    info = { capabilities: ["completion"], ...details };
    await assert.rejects(verifyLocal(config), /local/);
    await assert.rejects(kepos.check(), /local/);
    await assert.rejects(residents.checkLocal(), /local/);
    await assert.rejects(guide.run(job), /local/);
  }
  assert.deepEqual([...routes], ["/api/tags", "/api/show"]);
});
