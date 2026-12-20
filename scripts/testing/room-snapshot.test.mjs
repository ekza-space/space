import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { backupRooms, compareRooms, restoreRooms, verifySnapshot } from "../room-snapshot.mjs";

const command = fileURLToPath(new URL("../room-snapshot.mjs", import.meta.url));
const record = (version, revision = 1, label = "room") => JSON.stringify({
  state: { version, environmentId: "studio-grid", updatedAt: 1, objects: [
    { kind: "cube", label, id: "1", color: "#abc", position: [0, 0, 0], rotation: [0, 0, 0], scale: [3, 1, 3] },
  ] },
  revision, updated_by: "private-author", updated_at_ms: 100, future_field: "preserve me",
}, null, 2) + "\n";

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "ekza-snapshot-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const data = join(dir, "data");
  const rooms = join(data, "rooms");
  await mkdir(rooms, { recursive: true });
  return { data, rooms, backup: join(dir, "backup"), restored: join(dir, "restored") };
}

test("offline snapshot round-trips exact v1/v2/v3 bytes, never copying unrelated files", async t => {
  const { data, rooms, backup, restored } = await fixture(t);
  for (const version of [1, 2, 3]) await writeFile(join(rooms, version + ".json"), record(version, version + 7));
  await writeFile(join(data, ".env"), "not room data");
  const saved = await backupRooms(data, backup);
  assert.deepEqual(saved.rooms.map(r => [r.id, r.version, r.revision]), [[1, 1, 8], [2, 2, 9], [3, 3, 10]]);
  assert.deepEqual(await verifySnapshot(backup), saved);
  assert.deepEqual(await restoreRooms(backup, restored), saved);
  assert.deepEqual(await readdir(restored), ["rooms"]);
  assert.deepEqual(await compareRooms(backup, restored), []);
  assert.ok(!JSON.stringify(saved).includes("private-author"));
  for (const version of [1, 2, 3]) {
    assert.equal(await readFile(join(restored, "rooms", version + ".json"), "utf8"), record(version, version + 7));
  }
  await assert.rejects(restoreRooms(backup, data), { code: "EEXIST" });
  await assert.rejects(backupRooms(data, backup), { code: "EEXIST" });
  await assert.rejects(backupRooms(data, join(data, "unsafe")), /outside/);
  assert.deepEqual(await compareRooms(backup, data), []);
});

test("CLI distinguishes drift, including reused revisions, from broken input", async t => {
  const { data, rooms, backup, restored } = await fixture(t);
  for (const id of [1, 2, 3, 4]) await writeFile(join(rooms, id + ".json"), record(2, 7));
  const cli = (...args) => spawnSync(process.execPath, [command, ...args], { encoding: "utf8" });
  assert.equal(cli("backup", data, backup).status, 0);
  assert.equal(cli("verify", backup).status, 0);
  assert.equal(cli("compare", backup, data).status, 0);
  await writeFile(join(rooms, "1.json"), record(3, 8));
  await writeFile(join(rooms, "2.json"), record(2, 1));
  await writeFile(join(rooms, "3.json"), record(2, 7, "another world"));
  await rm(join(rooms, "4.json"));
  await writeFile(join(rooms, "5.json"), record(1));
  const result = cli("compare", backup, data);
  assert.equal(result.status, 2);
  assert.deepEqual(JSON.parse(result.stdout).map(r => r.reason),
    ["advanced", "regressed", "changed-at-same-revision", "missing", "added"]);
  assert.equal(cli("restore", backup, restored).status, 0);
  assert.equal(cli("restore", backup, restored).status, 1);
  assert.equal(await readFile(join(rooms, "1.json"), "utf8"), record(3, 8));
});

test("damaged, missing and injected files prevent restoring any rooms", async t => {
  const { data, rooms, backup, restored } = await fixture(t);
  await writeFile(join(rooms, "1.json"), record(1));
  await backupRooms(data, backup);
  const copy = join(backup, "rooms/1.json");
  await writeFile(copy, record(1, 1, "different"));
  await assert.rejects(restoreRooms(backup, restored), /differs/);
  await rm(copy);
  await assert.rejects(restoreRooms(backup, restored), /empty/);
  await writeFile(copy, record(1));
  await writeFile(join(backup, "rooms/2.json"), record(2));
  await assert.rejects(restoreRooms(backup, restored), /differs/);
  await assert.rejects(access(restored), { code: "ENOENT" });
});

test("rejects ambiguous, incomplete and unreadable inventories before copying", async t => {
  const { data, rooms, backup } = await fixture(t);
  await assert.rejects(backupRooms(data, backup), /No rooms/);
  for (const [name, value] of [
    ["1.json.tmp", record(1)], ["01.json", record(1)], ["0.json", record(1)], ["4294967296.json", record(1)],
    ["1.json", "{"], ["1.json", record(4)], ["1.json", record(1, -1)], ["1.json", record(1, 2 ** 53)],
  ]) {
    await writeFile(join(rooms, name), value);
    await assert.rejects(backupRooms(data, backup));
    await rm(join(rooms, name));
  }
  await writeFile(join(data, "other.json"), record(1));
  await symlink(join(data, "other.json"), join(rooms, "1.json"));
  await assert.rejects(backupRooms(data, backup), /regular file/);
  await assert.rejects(access(backup), { code: "ENOENT" });
});
