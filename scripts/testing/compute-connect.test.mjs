import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  copyFileSync,
  existsSync,
  lstatSync,
  linkSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { compute } from "../gpu/compute.mjs";
import { config } from "../gpu/compute-config.mjs";
import { withSlot } from "../gpu/slot.mjs";
import { MODEL } from "../teachers/model.mjs";

const windows = process.platform === "win32";
// The native Windows matrix uses this entry point for the public download.
if (windows) await import("./compute-screen.test.mjs");
const digest = "d".repeat(64);
const now = 1800000000;
const title = "NGC27";
const code = "ABCDEF123456";
const connect = ["connect", "--port", "11435", "--name", title];
const response = { reply: "private greeting", action: "help", target: 1 };

function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), "ekza-device-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function fixture(t) {
  const directory = temp(t);
  const logs = [];
  const local = [];
  const remote = [];
  const credentials = new Set();
  const controller = new AbortController();
  const f = {
    digest,
    code,
    expiresAt: now + 600,
    state: "pending",
    testMs: null,
    local,
    remote,
    logs,
    controller,
    directory,
    credentials,
    file: join(directory, "device.json"),
    lock: join(directory, "slot-0.lock"),
  };
  async function request(url, init) {
    const { origin, pathname } = new URL(url);
    assert.equal(init.redirect, "error");
    assert.ok(init.signal instanceof AbortSignal);
    const input = init.body && JSON.parse(init.body);
    if (origin === "http://127.0.0.1:11435") {
      assert.equal(new Headers(init.headers).get("authorization"), null);
      local.push({ pathname, input });
      if (pathname === "/api/tags")
        return Response.json({ models: [{ name: MODEL, digest: f.digest, size: 12, cloud: f.cloud }] });
      if (pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
      if (pathname === "/api/ps")
        return Response.json({ models: [{ name: MODEL, digest, size_vram: 1024 }] });
      assert.equal(pathname, "/api/generate");
      assert.ok(existsSync(f.lock), "all inference requires exclusive ownership");
      return Response.json({
        model: MODEL,
        done: true,
        prompt_eval_count: 7,
        eval_count: 4,
        extra: "never sent",
        response: JSON.stringify(f.output ?? response),
      });
    }
    assert.equal(origin, "https://wss.ekza.io");
    assert.equal(init.credentials, "omit");
    assert.equal(init.method, "POST");
    assert.match(init.headers.Authorization, /^Bearer [0-9a-f]{64}$/);
    credentials.add(init.headers.Authorization);
    remote.push(input);
    if (f.intercept) {
      const result = await f.intercept(input, init);
      if (result) return result;
    }
    if (["gpuLoad", "poll", "result"].includes(input.action)) {
      assert.equal(pathname, "/api/v1/compute/worker");
      if (input.action === "gpuLoad") return Response.json({ ok: true });
      if (input.action === "poll")
        return Response.json({
          job: { id: "job", model: MODEL, prompt: "fake turn", system: "fake system" },
        });
      controller.abort();
      return Response.json({ accepted: true });
    }
    assert.equal(pathname, "/api/v1/compute/device");
    const id = "a".repeat(32);
    if (input.action === "pair")
      return f.state === "pending"
        ? Response.json({ code: f.code, expiresAt: f.expiresAt, id })
        : new Response(null, { status: 409 });
    if (input.action === "test") {
      f.testMs = input.ms;
      f.state = "review";
    }
    if (input.action === "pause") f.state = "paused";
    if (input.action === "resume") f.state = "active";
    if (input.action === "revoke") f.state = "revoked";
    return Response.json({
      device: {
        id,
        name: title,
        digest,
        state: f.state,
        approved: f.state === "active",
        testMs: f.testMs,
        expiresAt: now + 86400,
      },
    });
  }
  f.run = (argv) =>
    compute(argv, {
      directory,
      request,
      signal: controller.signal,
      now: () => now * 1000,
      read: async (index) => (index === 0 ? 0 : undefined),
      log: (msg) => logs.push(msg),
    });
  return f;
}

test("connect pins the installed model, resends the same pending key and displays a short-lived code only there", async (t) => {
  const f = fixture(t);
  await f.run(connect);
  if (!windows) assert.equal(lstatSync(f.file).mode & 0o777, 0o600);
  const { key } = config(f.directory).load();
  if (windows) {
    const file = readFileSync(f.file, "utf8");
    assert.equal(JSON.parse(file).format, "ekza.compute.dpapi.v1");
    assert.ok(!file.includes(key) && !file.includes(digest));
  }
  assert.equal(f.logs.join(" ").includes(key), false);
  assert.match(f.logs.join(" "), /NGC27 .*https:\/\/compute\.ekza\.io .*ABCD-EF12-3456/);
  assert.ok(f.logs.join(" ").includes(digest));
  assert.deepEqual(f.remote, [{ action: "pair", name: title, digest }]);
  assert.deepEqual(
    f.local.map((r) => r.pathname),
    ["/api/tags", "/api/show"]
  );
  await f.run(["connect"]);
  f.state = "paired";
  f.logs.length = 0;
  await f.run(["connect"]);
  assert.match(f.logs.join(" "), /paired/);
  assert.doesNotMatch(f.logs.join(" "), /ABCD-EF12-3456/);
  assert.deepEqual([...f.credentials], ["Bearer " + key]);
  await assert.rejects(f.run(["connect", "--name", "replacement"]), /Already configured/);
  assert.equal(config(f.directory).load().key, key);
});

test("rejects unsafe settings, cloud models and expired or malformed pairing responses", async (t) => {
  const f = fixture(t);
  for (const flags of [
    ["--name", "../x"],
    ["--port", "80.1"],
    ["--port", "0"],
    ["--gpu", "16"],
    ["--key", "x"],
    ["--port", "1", "--port", "2"],
  ])
    await assert.rejects(f.run(["connect", ...flags]));
  assert.equal(f.local.length, 0);
  f.cloud = true;
  await assert.rejects(f.run(connect), /Ollama/);
  assert.equal(f.remote.length, 0);
  f.cloud = false;
  for (f.expiresAt of [now, now - 1, now + 601]) await assert.rejects(f.run(connect), /Unexpected/);
  f.expiresAt = now + 600;
  f.code = "ignore me";
  await assert.rejects(f.run(connect), /Unexpected/);
  assert.deepEqual(f.logs, []);
  f.code = code;
  await f.run(connect);
  assert.equal(f.credentials.size, 1);
});

test("Windows rejects plaintext, corrupted DPAPI, additional hard links and junctions before connecting", { skip: !windows }, async (t) => {
  const f = fixture(t);
  await f.run(connect);
  const envelope = JSON.parse(readFileSync(f.file, "utf8"));
  const plaintext = config(f.directory).load();
  linkSync(f.file, f.file + ".other");
  await assert.rejects(f.run(["status"]), /device.json/);
  rmSync(f.file + ".other");
  writeFileSync(f.file, JSON.stringify(plaintext));
  await assert.rejects(f.run(["status"]), /device.json/);
  const damaged = Buffer.from(envelope.payload, "base64");
  damaged[damaged.length - 1] ^= 1;
  writeFileSync(f.file, JSON.stringify({ ...envelope, payload: damaged.toString("base64") }));
  await assert.rejects(f.run(["status"]), /device.json/);
  const junction = join(temp(t), "linked");
  symlinkSync(f.directory, junction, "junction");
  assert.throws(() => config(junction), /device.json/);
  assert.throws(() => config(join(junction, "child")), /device.json/);
  assert.ok(!existsSync(join(f.directory, "child")));
  assert.equal(f.remote.length, 1);
});

test("a readable, malformed or symlinked config fails before any network call", { skip: windows }, async (t) => {
  const f = fixture(t);
  await f.run(connect);
  chmodSync(f.file, 0o644);
  await assert.rejects(f.run(["status"]), /0600/);
  chmodSync(f.file, 0o600);
  chmodSync(f.directory, 0o755);
  await assert.rejects(f.run(["status"]), /0700/);
  chmodSync(f.directory, 0o700);
  writeFileSync(f.file, '{"key":"invalid raw payload"}');
  await assert.rejects(f.run(["status"]), /0600/);
  renameSync(f.file, f.file + ".other");
  symlinkSync(f.file + ".other", f.file);
  await assert.rejects(f.run(["status"]), /0600/);
  assert.equal(f.remote.length, 1);
});

test("local test needs pairing and the correct model; only elapsed milliseconds go to the server", async (t) => {
  const f = fixture(t);
  await f.run(connect);
  await assert.rejects(f.run(["test"]), /Link/);
  f.state = "paired";
  await assert.rejects(f.run(["start"]), /test/);
  f.digest = "e".repeat(64);
  await assert.rejects(f.run(["test"]), /Ollama/);
  f.digest = digest;
  await withSlot(f.directory, () => assert.rejects(f.run(["test"]), { code: "EEXIST" }));
  assert.equal(
    f.local.some((r) => r.pathname === "/api/generate"),
    false
  );
  f.output = { reply: "invalid" };
  await assert.rejects(f.run(["test"]), /test failed/);
  f.output = response;
  await f.run(["test"]);
  const tests = f.remote.filter((r) => r.action === "test");
  assert.equal(tests.length, 1);
  assert.deepEqual(tests[0], { action: "test", ms: tests[0].ms });
  assert.ok(Number.isInteger(tests[0].ms) && tests[0].ms >= 1);
  assert.doesNotMatch(JSON.stringify([f.remote, f.logs]), /private greeting|Hello, Orbit|fake turn/);
  assert.equal(f.state, "review");
  assert.ok(!existsSync(f.lock));
  assert.match(f.local.at(-2).input.prompt, /Orbit Kitten/);
});

test("approved work goes through the personal bearer, optional telemetry and the shared Guide slot", async (t) => {
  const f = fixture(t);
  await f.run([...connect, "--gpu", "0"]);
  f.state = "active";
  f.testMs = 100;
  await withSlot(f.directory, () => assert.rejects(f.run(["start"]), { code: "EEXIST" }));
  await f.run(["start"]);
  assert.ok(!existsSync(f.lock));
  assert.equal(f.credentials.size, 1);
  assert.ok(f.remote.some((r) => r.action === "heartbeat"));
  assert.deepEqual(
    f.remote.find((r) => r.action === "gpuLoad"),
    { action: "gpuLoad", gpuPercent: 0 }
  );
  const result = f.remote.find((r) => r.action === "result");
  assert.equal(result.id, "job");
  assert.equal(result.result.response, JSON.stringify(response));
  assert.doesNotMatch(JSON.stringify(f.remote), /fake turn|fake system|never sent/);
});

test("the approved CLI stops on a revoked bearer without repeatedly polling or exposing response text", async (t) => {
  const f = fixture(t);
  await f.run(connect);
  f.state = "active";
  f.testMs = 10;
  f.intercept = (msg) =>
    msg.action === "poll" ? new Response("private response", { status: 410 }) : undefined;
  await assert.rejects(f.run(["start"]), /expired/);
  assert.equal(f.remote.filter((r) => r.action === "poll").length, 1);
  assert.equal(
    f.remote.some((r) => r.action === "gpuLoad"),
    false
  );
  assert.ok(!existsSync(f.lock));
  assert.doesNotMatch(JSON.stringify(f.logs), /private response/);
});

test("403 rechecks approval and releases the slot on pause; resume and revocation keep the same device", async (t) => {
  const f = fixture(t);
  await f.run(connect);
  f.state = "active";
  f.testMs = 22;
  f.intercept = (msg) => {
    if (msg.action === "poll") {
      f.state = "paused";
      return new Response(null, { status: 403 });
    }
  };
  const serving = f.run(["start"]);
  await setImmediate();
  assert.equal(f.remote.at(-1).action, "status");
  assert.match(f.logs.at(-1), /paused/);
  assert.ok(!existsSync(f.lock));
  f.controller.abort();
  await serving;
  await f.run(["resume"]);
  assert.equal(f.state, "active");
  await f.run(["pause"]);
  assert.equal(f.state, "paused");
  f.intercept = () => {
    throw Error("opaque network error");
  };
  await assert.rejects(f.run(["disconnect"]), /Cannot reach/);
  assert.ok(existsSync(f.file));
  f.intercept = undefined;
  await f.run(["disconnect"]);
  assert.equal(f.state, "revoked");
  assert.ok(!existsSync(f.file));
  await f.run(["disconnect"]);
});

test("heartbeats continue during a blocking poll and stop work when the server withdraws approval", async (t) => {
  const f = fixture(t);
  await f.run(connect);
  f.state = "active";
  f.testMs = 42;
  t.mock.timers.enable({ apis: ["setInterval"] });
  f.intercept = (msg, init) => {
    if (msg.action === "poll")
      return new Promise((resolve) => {
        init.signal.addEventListener("abort", () => resolve(Response.json({ job: null })), { once: true });
      });
  };
  const serving = f.run(["start"]);
  await setImmediate();
  assert.ok(existsSync(f.lock));
  assert.equal(f.remote.at(-1).action, "poll");
  f.state = "paused";
  t.mock.timers.tick(12000);
  await setImmediate();
  assert.equal(f.remote.at(-1).action, "heartbeat");
  assert.match(f.logs.at(-1), /paused/);
  assert.ok(!existsSync(f.lock));
  assert.equal(
    f.remote.some((r) => r.action === "result"),
    false
  );
  f.controller.abort();
  await serving;
});

test("a lost pairing response keeps the original private credential for recovery without logging errors", async (t) => {
  const f = fixture(t);
  f.intercept = () => {
    throw Error("secret transport detail");
  };
  await assert.rejects(f.run(connect), {
    message: "Cannot reach Compute. Check your network and try again.",
  });
  assert.equal(f.logs.length, 0);
  f.intercept = undefined;
  await f.run(["connect"]);
  assert.equal(f.credentials.size, 1);
  assert.equal(f.remote.length, 2);
});

test("the public bundle starts without operator credentials; the older operator still has its own entry", (t) => {
  for (const entry of ["../gpu/compute.mjs", "../characters/guide-worker.mjs"]) {
    const code = buildSync({
      entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
      platform: "node",
      target: "node22",
      format: "esm",
      bundle: true,
      write: false,
    }).outputFiles[0].text;
    assert.equal(code.includes("EKZA_HALL_WORKER_KEY_FILE"), entry.includes("guide-worker"));
    assert.equal((code.match(/import\.meta\.url ===/g) ?? []).length, 1);
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (
      !entry.includes("guide-worker") &&
      ["linux", "darwin", "win32"].includes(process.platform) &&
      (major > 22 || (major === 22 && minor >= 13))
    ) {
      const home = temp(t);
      const file = join(home, "Ekza Тест GPU.mjs");
      writeFileSync(file, code);
      const preload = new URL("./compute-windows-fixture.mjs", import.meta.url).href;
      const run = (...args) => execFileSync(process.execPath, ["--import", preload, file, ...args], {
        cwd: home,
        env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, SystemRoot: process.env.SystemRoot },
        encoding: "utf8",
        timeout: 45000,
      });
      const output = run("--help");
      assert.match(output, /connect .*--port/);
      assert.match(output, /Windows/);
      assert.match(run("connect", "--name", "Desktop"), /ABCD-EF12-3456/);
      const record = join(home, ".ekza", "compute", "device.json");
      assert.ok(existsSync(record));
      assert.match(run("status"), /Desktop .*paired/);
      assert.match(run("disconnect"), /disconnected/);
      assert.ok(!existsSync(record));
    }
  }
});

test("Windows archive launcher uses the installed Node and passes the GUI command", { skip: !windows }, async (t) => {
  const { unzipSync, strToU8 } = await import("fflate");
  const { computePackage } = await import("../gpu/compute-package.mjs");
  const directory = temp(t);
  const programFiles = join(directory, "Program Files");
  const runtime = join(programFiles, "nodejs");
  const folder = join(directory, "Ekza Compute");
  mkdirSync(runtime, { recursive: true });
  mkdirSync(folder);
  copyFileSync(process.execPath, join(runtime, "node.exe"));
  const files = unzipSync(computePackage(strToU8("console.log(JSON.stringify(process.argv.slice(1)));")));
  for (const name of ["Windows.cmd", "ekza-compute.mjs"])
    writeFileSync(join(folder, name), files["Ekza Compute/" + name]);
  const output = execFileSync(join(process.env.SystemRoot, "System32", "cmd.exe"), ["/d", "/c", "Windows.cmd"], {
    cwd: folder,
    env: { SystemRoot: process.env.SystemRoot, ProgramFiles: programFiles },
    encoding: "utf8", timeout: 15000,
  });
  assert.deepEqual(JSON.parse(output), [join(folder, "ekza-compute.mjs"), "gui"]);
});
