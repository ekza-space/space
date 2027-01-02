import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setImmediate } from "node:timers/promises";
import { createController } from "../gpu/compute-controller.mjs";
import { config } from "../gpu/compute-config.mjs";
import { withSlot } from "../gpu/slot.mjs";
import { MODEL } from "../teachers/model.mjs";

const digest = "d".repeat(64);
const code = "ABCDEF123456";
const connect = { action: "connect", name: "Desktop", index: 0 };
const wait = () => Promise.withResolvers();

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "ekza-panel-"));
  const signal = new AbortController();
  const f = {
    directory,
    signal,
    lock: join(directory, "slot-0.lock"),
    now: 1_800_000_000,
    local: [],
    calls: [],
    device: {
      id: "a".repeat(32),
      digest,
      name: "Desktop",
      state: "pending",
      testMs: null,
      approved: false,
      expiresAt: 1_800_086_400,
      online: false,
      replies: 0,
      gpuPercent: 0,
      private: "private text",
    },
  };
  async function request(url, init) {
    const { origin, pathname } = new URL(url);
    const input = init.body && JSON.parse(init.body);
    if (origin === "http://127.0.0.1:11434") {
      assert.equal(new Headers(init.headers).get("authorization"), null);
      f.local.push(pathname);
      if (pathname === "/api/tags")
        return Response.json({ models: [{ name: MODEL, digest, size: 12, cloud: f.cloud }] });
      if (pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
      if (pathname === "/api/ps") return Response.json({ models: [{ name: MODEL, digest, size_vram: 123 }] });
      assert.equal(pathname, "/api/generate");
      assert.ok(existsSync(f.lock));
      if (input.prompt && f.generating) {
        f.generating.resolve();
        await f.generated.promise;
      }
      return Response.json({
        model: MODEL,
        done: true,
        prompt_eval_count: 7,
        eval_count: 4,
        response: JSON.stringify({ reply: "private greeting", action: "help", target: 1 }),
      });
    }
    assert.equal(origin, "https://wss.ekza.io");
    f.calls.push(input);
    if (f.intercept) {
      const response = await f.intercept(input, init);
      if (response) return response;
    }
    const d = f.device;
    if (input.action === "pair") return Response.json({ id: d.id, code, expiresAt: f.now + 600 });
    if (input.action === "test") {
      d.testMs = input.ms;
      d.state = "review";
    }
    if (input.action === "heartbeat") d.online = true;
    if (input.action === "pause") d.state = "paused";
    if (input.action === "resume") d.state = "review";
    if (input.action === "revoke") d.state = "revoked";
    if (input.action === "gpuLoad") return Response.json({ ok: true });
    assert.equal(pathname, "/api/v1/compute/device");
    return Response.json({ device: d });
  }
  const panel = createController({
    directory,
    request,
    signal: signal.signal,
    now: () => f.now * 1000,
    read: async () => 0,
  });
  f.close = panel.close;
  f.act = (action) => panel.act(typeof action === "string" ? { action } : action);
  t.after(async () => {
    f.generated?.resolve();
    await panel.close();
    rmSync(directory, { force: true, recursive: true });
  });
  return f;
}

test("panel pairs, benchmarks, waits for approval and revokes without exposing secrets or text", async (t) => {
  const f = fixture(t);
  assert.deepEqual(await f.act("status"), { configured: false, device: null, running: false });
  const result = await f.act(connect);
  assert.equal(result.code, "ABCD-EF12-3456");
  assert.equal(result.expiresAt, f.now + 600);
  assert.equal(result.device.digest, digest);
  const { key, index } = config(f.directory).load();
  assert.ok(!JSON.stringify(result).includes(key));
  assert.equal(index, 0);
  assert.equal((await f.act("test")).error, "state");
  f.device.state = "paired";
  const paired = await f.act("status");
  assert.equal(paired.code, undefined);
  assert.equal(paired.device.state, "paired");
  assert.equal((await f.act("start")).error, "state");
  const tested = await f.act("test");
  assert.equal(tested.device.state, "review");
  assert.ok(tested.device.testMs >= 1);
  assert.doesNotMatch(JSON.stringify([tested, f.calls]), /private|Hello|ABCD-EF12/);
  assert.equal((await f.act("start")).running, true);
  assert.equal((await f.act("start")).error, "state");
  assert.equal((await f.act("pause")).device.state, "paused");
  assert.equal((await f.act("resume")).device.state, "review");
  assert.equal((await f.act("stop")).running, false);
  assert.equal(
    f.calls.some((item) => item.action === "poll"),
    false
  );
  assert.equal((await f.act("disconnect")).configured, false);
  assert.equal(config(f.directory).load(), undefined);
});

test("only permitted actions and local models can create a device, expired codes disappear", async (t) => {
  const f = fixture(t);
  for (const bad of [
    null,
    { action: "fake" },
    { ...connect, key: "a" },
    { ...connect, port: 88 },
    { ...connect, name: "/" },
    { ...connect, index: 16 },
  ])
    assert.equal((await f.act(bad)).error, "invalid");
  assert.deepEqual(f.local, []);
  f.cloud = true;
  assert.equal((await f.act(connect)).error, "model");
  assert.deepEqual(f.calls, []);
  f.cloud = false;
  await f.act(connect);
  f.now += 600;
  assert.equal((await f.act("status")).code, undefined);
  assert.equal((await f.act("connect")).expiresAt, f.now + 600);
  assert.equal((await f.act({ ...connect, name: "Other" })).error, "state");
});

test("status uses only server counts, preserves zero and drops stale or malformed samples", async (t) => {
  const f = fixture(t);
  await f.act(connect);
  Object.assign(f.device, { state: "active", replies: 984, online: true });
  const { device } = await f.act("status");
  assert.equal(device.replies, 984);
  assert.equal(device.gpuPercent, 0);
  assert.ok(!("private" in device));
  f.device.replies = -1;
  f.device.gpuPercent = 101;
  const invalid = await f.act("status");
  assert.equal(invalid.device.replies, null);
  assert.equal(invalid.device.gpuPercent, null);
  f.device.gpuPercent = 48;
  f.device.online = false;
  assert.equal((await f.act("status")).device.gpuPercent, null);
});

test("concurrent controls are refused and polling does not repeat an active mutation", async (t) => {
  const f = fixture(t);
  const ready = wait();
  f.intercept = () => ready.promise;
  const operation = f.act(connect);
  await setImmediate();
  assert.equal((await f.act("status")).busy, "connect");
  assert.equal((await f.act(connect)).error, "busy");
  ready.resolve();
  assert.ok((await operation).code);
  assert.equal(f.calls.length, 1);
});

test("owner pause stays authoritative and only confirmed revocation removes the binding", async (t) => {
  const f = fixture(t);
  await f.act(connect);
  f.intercept = () => new Response(null, { status: 403 });
  assert.equal((await f.act("resume")).error, "owner");
  f.intercept = () => {
    throw Error("sensitive network error");
  };
  const failed = await f.act("disconnect");
  assert.equal(failed.error, "network");
  assert.doesNotMatch(JSON.stringify(failed), /sensitive/);
  assert.ok(config(f.directory).load());
  f.intercept = () => new Response(null, { status: 410 });
  assert.equal((await f.act("status")).error, "access");
  assert.equal((await f.act("disconnect")).configured, false);
});

test("a stale window cannot revoke a replacement binding", async (t) => {
  const f = fixture(t);
  await f.act(connect);
  const store = config(f.directory);
  store.forget(store.load().key);
  const replacement = store.create({ name: "New", port: 11434 }, digest);
  assert.equal((await f.act("disconnect")).error, "config");
  assert.equal(store.load().key, replacement.key);
  assert.equal(f.calls.length, 1);
});

test(
  "closing the panel drains the in-flight response and releases the shared GPU slot",
  { timeout: 10000 },
  async (t) => {
    const f = fixture(t);
    await f.act(connect);
    Object.assign(f.device, { state: "active", testMs: 42, approved: true });
    f.generating = wait();
    f.generated = wait();
    f.intercept = ({ action }) => {
      if (action === "poll")
        return Response.json({ job: { id: "job", model: MODEL, prompt: "fake", system: "mock" } });
      if (action === "result") return Response.json({ accepted: true });
    };
    assert.ok((await f.act("start")).running);
    await f.generating.promise;
    f.signal.abort();
    assert.ok(existsSync(f.lock));
    f.generated.resolve();
    await f.close();
    assert.equal(existsSync(f.lock), false);
    assert.equal(f.calls.filter((item) => item.action === "result").length, 1);
    assert.equal((await f.act("start")).error, "closed");
  }
);

test("refreshes coalesce and cannot overlap a requested control", async (t) => {
  const f = fixture(t);
  await f.act(connect);
  f.device.state = "paired";
  const ready = wait();
  f.intercept = (input) => (input.action === "status" ? ready.promise : undefined);
  const first = f.act("status");
  const second = f.act("status");
  const pause = f.act("pause");
  await setImmediate();
  assert.deepEqual(
    f.calls.map((item) => item.action),
    ["pair", "status"]
  );
  ready.resolve();
  await Promise.all([first, second]);
  assert.equal((await pause).device.state, "paused");
});

test("a conflicting worker never takes the slot and errors persist across refreshes", async (t) => {
  const f = fixture(t);
  await f.act(connect);
  Object.assign(f.device, { state: "active", testMs: 42, approved: true });
  await withSlot(f.directory, async () => {
    await f.act("start");
    await setImmediate();
    for (let i = 0; i < 2; i++) {
      const current = await f.act("status");
      assert.equal(current.error, "occupied");
      assert.equal(current.running, false);
    }
    assert.ok(existsSync(f.lock));
  });
  assert.equal(
    f.calls.some((item) => item.action === "poll"),
    false
  );
});

test("the first status check is read-only and an aborted controller never enrolls", async (t) => {
  const f = fixture(t);
  const directory = join(f.directory, "not-created");
  const controller = createController({
    directory,
    signal: f.signal.signal,
    request: async () => assert.fail(),
  });
  assert.equal((await controller.act({ action: "status" })).configured, false);
  assert.ok(!existsSync(directory));
  f.signal.abort();
  assert.equal((await controller.act(connect)).error, "closed");
  await controller.close();
  assert.ok(!existsSync(directory));
});
