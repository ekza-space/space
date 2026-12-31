import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { chmodSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { WebSocketServer } from "ws";
import { channel, generateKey, publicName } from "./channel.mjs";
import { connect, historyDirectory } from "./host.mjs";

const desktop = { historyOption: "--desktop-history" };

test("manual and paired workers use separate libraries and reject path arguments", () => {
  const home = tmpdir();
  const base = join(home, ".local/share/ekza-kepos");
  const deviceId = "a".repeat(32);
  assert.equal(historyDirectory({}, home), join(base, "history"));
  assert.equal(historyDirectory({ deviceId }, home), join(base, "history-" + deviceId));
  assert.throws(() => historyDirectory({ historyOption: "/arbitrary" }, home), /Unknown history/);
  assert.throws(() => historyDirectory({ deviceId: "../other" }, home), /Invalid device/);
  assert.throws(() => historyDirectory({ deviceId, ...desktop }, home), /Invalid device/);
  assert.throws(() => historyDirectory(desktop, home, "win32"), /macOS or Linux/);
});

function library(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, "kepos.sqlite");
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE fixture (id TEXT)");
  db.close();
  chmodSync(path, 0o600);
  return path;
}

test(
  "desktop history follows Kepos profile selection and requires an existing private database",
  { skip: process.platform === "win32" },
  (t) => {
    const home = mkdtempSync(join(tmpdir(), "ekza-history-"));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const dir = join(home, "Library/Application Support/QwenRunner/conversations");
    const linux = join(home, ".local/share/kepos/conversations");
    const select = () => historyDirectory(desktop, home, "darwin");
    library(linux);
    assert.equal(historyDirectory(desktop, home, "linux"), linux);
    assert.throws(select, { code: "ENOENT" });
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    assert.throws(() => historyDirectory(desktop, home, "linux"), { code: "ENOENT" });
    const db = library(dir);
    assert.equal(select(), dir);
    assert.equal(historyDirectory(desktop, home, "linux"), dir);
    chmodSync(dir, 0o755);
    assert.throws(select, /owner-only/);
    chmodSync(dir, 0o700);
    chmodSync(db, 0o644);
    assert.throws(select, /owner-only/);
    chmodSync(db, 0o600);
    const copy = join(home, "link");
    linkSync(db, copy);
    assert.throws(select, /private/);
    rmSync(db);
    symlinkSync(copy, db);
    assert.throws(select, /owner-only/);
    rmSync(db);
    writeFileSync(db, "invalid", { mode: 0o600 });
    assert.throws(select, /existing/);
  },
);

test("owner-only hosts reject guest requests even for temporary chat", { timeout: 5000 }, async (t) => {
  const relay = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => relay.close());
  await once(relay, "listening");
  const keys = generateKey();
  const browser = generateKey();
  const id = "b".repeat(48);
  const box = channel(browser, publicName(keys), id);
  const host = connect({
    url: "ws://127.0.0.1:" + relay.address().port,
    keys,
    ownerOnly: true,
    closed() {},
  });
  t.after(() => host.close());
  const [ws] = await once(relay, "connection");
  await once(ws, "message");
  ws.send(JSON.stringify({ open: id, role: "guest", key: publicName(browser) }));
  const body = JSON.stringify({ question: "Hello", turns: [] });
  const request = box.seal({ seq: 1, path: "/temporary", body, role: "owner" });
  ws.send(Buffer.concat([Buffer.from(id), request]));
  const [reply] = await once(ws, "message");
  assert.deepEqual(box.open(reply.subarray(48)), { seq: 1, error: 403 });
});
