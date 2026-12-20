// Offline only. Stop writers or use a consistent filesystem snapshot first.
// No configuration, credentials or network access are needed.
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, readdir, realpath, rename, rmdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";

const format = "ekza-room-snapshot-v1";
const manifestName = "room-snapshot.json";

async function regularBytes(path) {
  if (!(await lstat(path)).isFile()) throw new Error("Expected a regular file at " + path);
  return readFile(path);
}

async function inspect(rooms, name) {
  const match = /^([1-9][0-9]*)\.json$/.exec(name);
  if (!match || Number(match[1]) > 0xffffffff) throw new Error("Unexpected file in rooms directory: " + name);
  const bytes = await regularBytes(join(rooms, name));
  let record;
  try {
    record = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("Invalid room JSON in " + name);
  }
  const { state, revision } = record ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || ![1, 2, 3].includes(state?.version)
      || typeof state.environmentId !== "string" || !Number.isSafeInteger(state.updatedAt)
      || state.updatedAt < 0 || !Array.isArray(state.objects) || state.objects.length > 200) {
    throw new Error("Unsupported room header in " + name);
  }
  return {
    bytes,
    summary: {
      id: Number(match[1]), revision, version: state.version, objects: state.objects.length,
      bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
    },
  };
}

async function inventory(root, copyTo) {
  const rooms = join(root, "rooms");
  if (!(await lstat(rooms)).isDirectory()) throw new Error("Missing regular rooms directory in " + root);
  const entries = [];
  for (const name of (await readdir(rooms)).sort()) {
    const { bytes, summary } = await inspect(rooms, name);
    if (copyTo) await writeFile(join(copyTo, name), bytes, { flag: "wx", mode: 0o600 });
    entries.push(summary);
  }
  return { format, rooms: entries.sort((a, b) => a.id - b.id) };
}

function requireMatch(actual, expected) {
  if (!actual.rooms.length || !isDeepStrictEqual(actual, expected)) {
    throw new Error("Room inventory is empty or differs from the expected snapshot");
  }
}

export async function verifySnapshot(root) {
  const bytes = await regularBytes(join(root, manifestName));
  const actual = await inventory(root);
  requireMatch(actual, JSON.parse(bytes.toString("utf8")));
  return actual;
}

async function copyFresh(source, target, restoring) {
  const root = await realpath(source);
  const parent = await realpath(dirname(resolve(target)));
  const destination = join(parent, basename(resolve(target)));
  if (destination === root || destination.startsWith(root + sep)) {
    throw new Error("Choose a new destination outside the source tree");
  }
  const expected = restoring ? await verifySnapshot(root) : await inventory(root);
  if (!expected.rooms.length) throw new Error("No rooms to copy");
  // Exclusive creation prevents merging, overwriting, or reusing old data.
  // Never expose a partially populated rooms/ to a server.
  await mkdir(destination, { mode: 0o700 });
  const pending = join(destination, "pending");
  await mkdir(pending, { mode: 0o700 });
  await mkdir(join(pending, "rooms"), { mode: 0o700 });
  requireMatch(await inventory(root, join(pending, "rooms")), expected);
  requireMatch(await inventory(pending), expected);
  requireMatch(await inventory(root), expected);
  if (!restoring) {
    await writeFile(join(destination, manifestName), JSON.stringify(expected, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  }
  await rename(join(pending, "rooms"), join(destination, "rooms"));
  await rmdir(pending);
  return expected;
}

export const backupRooms = (data, backup) => copyFresh(data, backup, false);
export const restoreRooms = (backup, freshData) => copyFresh(backup, freshData, true);

export async function compareRooms(backup, data) {
  const before = new Map((await verifySnapshot(backup)).rooms.map(r => [r.id, r]));
  const after = new Map((await inventory(data)).rooms.map(r => [r.id, r]));
  const changes = [];
  for (const id of [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a - b)) {
    const a = before.get(id);
    const b = after.get(id);
    if (a?.sha256 === b?.sha256) continue;
    const reason = !a ? "added" : !b ? "missing" : a.revision < b.revision ? "advanced"
      : a.revision > b.revision ? "regressed" : "changed-at-same-revision";
    changes.push({ id, reason, before: a?.revision ?? null, after: b?.revision ?? null });
  }
  return changes;
}

async function cli([command, ...args]) {
  const operations = new Map([
    ["backup", backupRooms], ["verify", verifySnapshot], ["compare", compareRooms], ["restore", restoreRooms],
  ]);
  const run = operations.get(command);
  if (!run || args.length !== (command === "verify" ? 1 : 2) || args.some(arg => !arg.trim())) {
    throw new Error("Use backup DATA NEW_BACKUP | verify BACKUP | compare BACKUP DATA | restore BACKUP NEW_DATA");
  }
  const result = await run(...args);
  if (command === "compare" && result.length) process.exitCode = 2;
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
