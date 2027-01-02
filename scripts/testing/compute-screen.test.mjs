import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { request as http } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { launchGui } from "../gpu/compute-gui.mjs";
import { MODEL } from "../teachers/model.mjs";
import { modelSetup } from "../gpu/compute-model.mjs";
import { personalBuild } from "../gpu/local.mjs";

// Exercise the real loopback transport. No browser, real profile, Ollama or
// external API is used. Keep the ephemeral grant out of logs and assertions.
async function panel(t, backend) {
  const directory = mkdtempSync(join(tmpdir(), "ekza-screen-"));
  const stop = new AbortController();
  const opened = Promise.withResolvers();
  const closed = launchGui({ directory, request: backend, signal: stop.signal, log: () => {} }, opened.resolve);
  t.after(async () => {
    stop.abort();
    await closed;
    rmSync(directory, { recursive: true, force: true });
  });
  const url = new URL(await Promise.race([opened.promise, closed]));
  assert.ok(url.protocol === "http:" && url.hostname === "127.0.0.1" && !url.search);
  const grant = url.hash.slice(1);
  assert.ok(/^[0-9a-f]{64}$/.test(grant));

  function send({ path = "/control", method = "POST", headers, body = "" } = {}) {
    return new Promise((resolve, reject) => {
      const fields = {
        host: url.host,
        origin: url.origin,
        "content-type": "application/json",
        "x-ekza-local": grant,
        ...headers,
      };
      if (fields["x-ekza-local"] === undefined) delete fields["x-ekza-local"];
      const req = http(
        {
          hostname: "127.0.0.1",
          port: url.port,
          path,
          method,
          agent: false,
          headers: fields,
        },
        (res) => {
          let text = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            text += chunk;
          });
          res.on("error", reject);
          res.on("end", () => {
            if (text.includes(grant)) return reject(new Error("Local capability disclosed"));
            resolve({ status: res.statusCode, headers: res.headers, text });
          });
        }
      );
      req.on("error", reject);
      req.setTimeout(8000, () => req.destroy(new Error("Panel timed out")));
      req.end(body);
    });
  }
  async function act(action, data = {}) {
    const response = await send({ body: JSON.stringify({ action, ...data }) });
    assert.equal(response.status, 200);
    return JSON.parse(response.text);
  }
  return { send, act, closed };
}

test("panel assets are inert without a grant and controls require an exact local origin", async (t) => {
  let calls = 0;
  const { send, act, closed } = await panel(t, async () => {
    calls++;
    throw Error();
  });
  for (const path of ["/", "/panel.js", "/panel.css"]) {
    const r = await send({ path, method: "GET", headers: { "x-ekza-local": undefined } });
    assert.equal(r.status, 200);
    assert.ok(r.text.length > 10);
    assert.equal(r.headers["cache-control"], "no-store");
    assert.equal(r.headers["referrer-policy"], "no-referrer");
    assert.match(r.headers["content-security-policy"], /frame-ancestors 'none'/);
    assert.equal(r.headers["access-control-allow-origin"], undefined);
  }
  const body = JSON.stringify({ action: "check" });
  for (const headers of [
    { host: "localhost" },
    { origin: "https://space.ekza.io" },
    { origin: "null" },
    { "sec-fetch-site": "cross-site" },
    { "content-type": "text/plain" },
    { "x-ekza-local": undefined },
    { "x-ekza-local": "b".repeat(64) },
  ])
    assert.equal((await send({ headers, body })).status, 403);
  assert.equal((await send({ method: "GET" })).status, 404);
  assert.equal((await send({ method: "OPTIONS" })).status, 403);
  assert.equal((await send({ path: "/control?check", body })).status, 403);
  for (const input of ["{", "null", '{"action":"unknown"}', '{"action":"check","port":1}'])
    assert.equal((await send({ body: input })).status, 400);
  assert.equal((await send({ body: " ".repeat(513) })).status, 413);
  assert.equal(calls, 0);
  assert.equal((await act("quit")).closing, true);
  await closed;
});

function mockDownload(t) {
  const requests = [];
  const installed = new Set();
  let stream;
  const backend = async (target, init) => {
    const { origin, pathname } = new URL(target);
    assert.ok(origin === "http://127.0.0.1:11434");
    assert.equal(init.redirect, "error");
    if (pathname === "/api/tags")
      return Response.json({ models: [...installed].map((name) => ({ name, size: 12, digest: "a".repeat(64) })) });
    if (pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
    assert.equal(pathname, "/api/pull");
    assert.equal(init.method, "POST");
    requests.push({ data: JSON.parse(init.body), signal: init.signal });
    return new Response(
      new ReadableStream({
        start(controller) {
          stream = controller;
          init.signal.addEventListener("abort", () => controller.error(Error("cancelled")), { once: true });
        },
      })
    );
  };
  return panel(t, backend).then((api) => ({
    ...api,
    requests,
    write: (text) => stream.enqueue(new TextEncoder().encode(text)),
    installed,
    finish: (install = false) => {
      if (install) installed.add(requests.at(-1).data.model);
      stream.close();
    },
  }));
}

test("quick download needs confirmation, uses the Orbit model and handles split progress records", async (t) => {
  const { send, act, requests, write, finish } = await mockDownload(t);
  assert.equal((await act("pull", { confirm: true })).error, "state");
  assert.equal((await act("check")).model, "missing");
  for (const confirm of [undefined, false, 1, "true"])
    assert.equal((await act("pull", { confirm })).error, "state");
  const alternate = JSON.stringify({ action: "pull", confirm: true, model: "other" });
  assert.equal((await send({ body: alternate })).status, 400);
  assert.equal(requests.length, 0);
  assert.equal((await act("pull", { confirm: true })).model, "downloading");
  assert.equal((await act("pull", { confirm: true })).error, "state");
  assert.equal((await act("connect")).error, "busy");
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].data, { model: MODEL, stream: true });
  write('{"digest":"a","completed":10}\n{"digest":"a","compl');
  write('eted":12}\n{"digest":"b","completed":3}\n');
  await setImmediate();
  const progress = await act("status");
  assert.equal(progress.model, "downloading");
  assert.equal(progress.downloaded, 15);
  write('{"status":"succ');
  write('ess"}');
  finish(true);
  await setImmediate();
  assert.equal((await act("status")).model, "ready");
});

test("cancel and quit abort the local download, incomplete streams cannot claim success", async (t) => {
  const { act, requests, write, finish, closed } = await mockDownload(t);
  await act("check");
  await act("pull", { confirm: true });
  assert.equal((await act("cancel")).model, "missing");
  assert.ok(requests[0].signal.aborted);
  await act("pull", { confirm: true });
  write('{"status":"pulling"}\n');
  finish();
  await setImmediate();
  assert.equal((await act("status")).model, "failed");
  await act("check");
  await act("pull", { confirm: true });
  await act("quit");
  await closed;
  assert.ok(requests[2].signal.aborted);
});

test("the GUI requires confirmation to revoke and clear an installation", async (t) => {
  const digest = "d".repeat(64);
  const id = "a".repeat(32);
  const expiresAt = Math.floor(Date.now() / 1000) + 580;
  let revocations = 0;
  const { act } = await panel(t, async (target, init) => {
    const { origin, pathname } = new URL(target);
    if (origin === "http://127.0.0.1:11434") {
      if (pathname === "/api/tags") return Response.json({ models: [{ name: MODEL, digest, size: 12 }] });
      assert.equal(pathname, "/api/show");
      return Response.json({ capabilities: ["completion"] });
    }
    assert.ok(origin === "https://wss.ekza.io");
    assert.equal(pathname, "/api/v1/compute/device");
    const { action } = JSON.parse(init.body);
    if (action === "pair") return Response.json({ id, code: "ABCDEF123456", expiresAt });
    if (action === "revoke") revocations++;
    return Response.json({
      device: {
        id,
        digest,
        expiresAt,
        name: "Desktop",
        testMs: null,
        approved: false,
        state: action === "revoke" ? "revoked" : "paired",
      },
    });
  });
  assert.equal((await act("check")).model, "ready");
  assert.equal((await act("connect", { name: "Desktop" })).configured, true);
  assert.equal((await act("disconnect")).error, "state");
  assert.equal((await act("disconnect", { confirm: "true" })).error, "state");
  assert.equal(revocations, 0);
  assert.equal((await act("disconnect", { confirm: true })).configured, false);
  assert.equal(revocations, 1);
  assert.equal((await act("status")).device, null);
});

test("the library only downloads selected public tags and keeps pairing tied to Orbit", async (t) => {
  const { act, requests, send, write, finish } = await mockDownload(t);
  const initial = await act("check");
  assert.deepEqual(initial.library.map(({ tag }) => tag), [MODEL, "gemma3:4b", "gemma4:26b"]);
  for (const item of ["__proto__", "other", "gemma3:4b", "https://example.net", "gemma3:cloud", ""])
    assert.equal((await act("pull", { item, confirm: true })).error, "state");
  for (const input of [{ action: "check", item: "studio" }, { action: "pull", item: ["studio"], confirm: true }])
    assert.equal((await send({ body: JSON.stringify(input) })).status, 400);
  assert.equal((await act("pull", { item: "studio" })).error, "state");
  assert.equal(requests.length, 0);
  const active = await act("pull", { item: "studio", confirm: true });
  assert.equal(active.model, "missing");
  assert.equal(active.fetching, "studio");
  assert.equal(active.library[1].state, "downloading");
  for (const action of ["test", "start", "connect", "disconnect"])
    assert.equal((await act(action)).error, "busy");
  assert.equal((await act("pull", { item: "orbit", confirm: true })).error, "state");
  assert.deepEqual(requests.map((r) => r.data), [{ model: "gemma3:4b", stream: true }]);
  write('{"status":"success"}\n');
  finish(true);
  await setImmediate();
  const after = await act("status");
  assert.equal(after.fetching, undefined);
  assert.equal(after.model, "missing");
  assert.equal(after.library[1].state, "ready");
  assert.equal((await act("pull", { item: "studio", confirm: true })).error, "state");
  assert.equal(requests.length, 1);
});

test("cancel only changes the selected entry and success requires a verified local model", async (t) => {
  const { act, requests, write, finish, installed } = await mockDownload(t);
  installed.add(MODEL);
  assert.equal((await act("check")).model, "ready");
  const pull = () => act("pull", { item: "studio", confirm: true });
  await pull();
  const after = await act("cancel");
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(after.model, "ready");
  assert.equal(after.library[1].state, "missing");
  await pull();
  write('{"status":"success"}\n');
  finish();
  await setImmediate();
  assert.equal((await act("status")).library[1].state, "incompatible");
  await act("check");
  installed.add("gemma3:4b"); // installed elsewhere after checking
  await pull();
  await setImmediate();
  assert.equal((await act("status")).library[1].state, "ready");
  assert.equal(requests.length, 2);
});

test("MLX requires Apple Silicon and the exact local personal build, runner and quantization", async () => {
  const build = personalBuild("gemma4:26b");
  const info = { runner: "mlx", family: "gemma4", quantization_level: "nvfp4" };
  let details = info, digest = build.digest;
  const calls = [];
  const backend = async (target) => {
    const { pathname, port } = new URL(target);
    calls.push([pathname, port]);
    if (pathname === "/api/show") return Response.json({ details, capabilities: ["completion"] });
    return Response.json({ models: [
      { name: build.model, size: 12, digest },
      { name: "unrelated-private-model", size: 25 },
    ] });
  };
  const make = (apple) => modelSetup(backend, new AbortController().signal, apple);
  const other = make(false);
  await other.check({ port: 11435 });
  assert.equal(other.snapshot().library[2].state, "unsupported");
  assert.equal(other.pull("mlx"), false);
  assert.doesNotMatch(JSON.stringify(other.snapshot()), /unrelated-private/);
  const mac = make(true);
  const verify = async (state) => {
    await mac.check({ port: 11435 });
    assert.equal(mac.snapshot().library[2].state, state);
  };
  await verify("ready");
  details = { ...info, runner: "llama" };
  await verify("incompatible");
  details = { ...info, quantization_level: "q4" };
  await verify("incompatible");
  details = info;
  digest = "f".repeat(64);
  await verify("incompatible");
  assert.ok(calls.every(([path, port]) => port === "11435" && path !== "/api/pull"));
});

test("unavailable Ollama, saved digest mismatches and remote aliases cannot show installed", async () => {
  let offline = true;
  const library = modelSetup(async (target) => {
    if (offline) throw Error("offline");
    if (new URL(target).pathname === "/api/show")
      return Response.json({ remote_host: "remote", capabilities: ["completion"] });
    return Response.json({ models: [MODEL, "gemma3:4b"].map((name) => ({ name, digest: "e".repeat(64), size: 12 })) });
  }, new AbortController().signal);
  await library.check();
  assert.equal(library.snapshot().model, "offline");
  assert.equal(library.pull("studio"), false);
  offline = false;
  await library.check({ digest: "f".repeat(64) });
  assert.equal(library.snapshot().model, "incompatible");
  assert.equal(library.snapshot().library[1].state, "incompatible");
  assert.equal(library.pull("orbit"), false);
});
