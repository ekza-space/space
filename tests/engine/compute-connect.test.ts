import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountScore,
  pairingCode,
  claimRequest,
  phase,
  prefersPowerShell,
  upsert,
  type Device,
} from "../../src/compute/connect";

test("setup suggests PowerShell on Windows and leaves other browsers on terminal instructions", () => {
  assert.ok(prefersPowerShell("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"));
  for (const ua of ["", "Mozilla/5.0 (Macintosh; Intel Mac OS X)", "X11; Linux x86_64", "Android 14", "iPhone"])
    assert.equal(prefersPowerShell(ua), false);
});

const pending: Device = {
  id: "c".repeat(32),
  digest: "d".repeat(64),
  name: "GPU 1",
  state: "pending",
  approved: false,
  testMs: null,
  online: false,
  expiresAt: 12345,
  replies: 0,
  lastSeen: null,
  gpuPercent: null,
};
const code = "ab12 cd34-EF56";

test("pairing accepts only twelve hex digits with optional spacing and dashes", () => {
  assert.equal(pairingCode(code), "AB12CD34EF56");
  assert.equal(pairingCode(" ABCD-1234-EF56\n"), "ABCD1234EF56");
  for (const bad of ["", "AB12EF56", "ABCDEF1234567", "AB12-ZZZZ-EF56", "abcd.1234.ef56", "0xABCDEF123456"])
    assert.equal(pairingCode(bad), "");
});

test("claim binds consent to the previewed device and requires an unexpired code", () => {
  assert.equal(claimRequest(code, pending, false, 1), null);
  assert.equal(claimRequest(code, pending, true, pending.expiresAt), null);
  assert.equal(claimRequest(code, { ...pending, state: "active" }, true, 1), null);
  assert.equal(claimRequest(code, { ...pending, digest: "" }, true, 1), null);
  assert.equal(claimRequest("bad", pending, true, 1), null);
  assert.deepEqual(claimRequest(code, pending, true, 1), {
    action: "claim",
    id: pending.id,
    code: "AB12CD34EF56",
    allowGuide: true,
  });
});

test("a heartbeat alone never implies approval or completed local test", () => {
  const d: Device = { ...pending, state: "active", approved: true, online: true, testMs: 125 };
  assert.equal(phase(d, 1), "online");
  assert.equal(phase(d, 12345), "expired");
  assert.equal(phase({ ...d, online: false }, 1), "offline");
  assert.equal(phase({ ...d, testMs: null }, 1), "test");
  assert.equal(phase({ ...d, approved: false }, 1), "review");
  assert.equal(phase({ ...d, state: "review" }, 1), "review");
  assert.equal(phase({ ...d, state: "paused" }, 1), "paused");
  assert.equal(phase({ ...d, state: "revoked" }, 1), "revoked");
});

test("update a single device and remove revoked access", () => {
  const first: Device = { ...pending, state: "paired" };
  const second = { ...first, id: "b".repeat(32) };
  const paused: Device = { ...first, state: "paused" };
  const devices = upsert([second], first);
  assert.deepEqual(upsert(devices, paused), [paused, second]);
  assert.deepEqual(upsert(devices, { ...first, state: "revoked" }), [second]);
});

test("account points must be complete, safe server counters even after the last device is unlinked", () => {
  for (const raw of [
    null,
    {},
    2,
    undefined,
    { total: "8", today: 1 },
    { total: 0, today: 1 },
    { total: -1, today: -2 },
    { total: 1.3, today: 0 },
    { total: 2 ** 53, today: 0 },
  ]) {
    assert.equal(accountScore(raw), null);
  }
  assert.deepEqual(accountScore({ total: 0, today: 0 }), { total: 0, today: 0 });
  assert.deepEqual(accountScore({ total: 5, today: 2, devices: [] }), { total: 5, today: 2 });
});
