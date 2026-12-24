// Pin a reviewed Hub release for the web client and the authority together.
// Only public game renditions may enter this folder, never private purchases.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const [hub, rust] = process.argv.slice(2);
assert(hub && rust, "Usage: node scripts/sync-space-props.mjs <hub checkout> <room server checkout>");
const from = resolve(hub, "web/public/room-props"),
  to = resolve("public/room-props");
const manifest = await readFile(join(from, "catalog.json"), "utf8");
const pack = JSON.parse(manifest);
const pinned = resolve("src/features/props/catalog.json");
const server = resolve(rust, "src/realtime/room-props.json");
const existing = JSON.parse(
  await readFile(pinned, "utf8").catch((e) => {
    if (e.code === "ENOENT") return '{"items":[]}';
    throw e;
  }),
);
assert.equal(pack.schema, "ekza.space.props.v1");
assert(pack.items.length && pack.items.length <= 128);
const ids = new Set(),
  files = [];
for (const p of pack.items) {
  assert(/^[a-z][a-z0-9-]{1,47}$/.test(p.id) && !ids.has(p.id));
  ids.add(p.id);
  assert.equal(
    existing.items.find((row) => row.id === p.id)?.sha256 ?? p.sha256,
    p.sha256,
    "Publish a new ID for a new rendition",
  );
  assert(p.author && p.license && p.category && p.title && /^[0-9a-f]{64}$/.test(p.sha256));
  assert(Number.isSafeInteger(p.priceMinor) && p.priceMinor >= 0 && p.currency === "USD");
  assert(
    p.priceMinor === 0 || p.publicPlacementPreview === true,
    "Paid renditions need explicit public preview permission",
  );
  assert(p.size.length === 3 && p.size.every((n) => Number.isFinite(n) && n > 0 && n <= 4.5));
  const name = p.sha256 + ".glb",
    data = await readFile(join(from, name));
  assert.equal(createHash("sha256").update(data).digest("hex"), p.sha256);
  assert(data.length === p.bytes && data.length < 1024 * 1024);
  const doc = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
  assert(
    data.toString("ascii", 0, 4) === "glTF" && !doc.images && doc.buffers.length === 1 && !doc.buffers[0].uri,
  );
  const poster = p.id + ".png";
  files.push([name, data], [poster, await readFile(join(from, poster))]);
}
await mkdir(to, { recursive: true });
files.push(["LICENSE.txt", await readFile(join(from, "LICENSE.txt"))]);
for (const [name, bytes] of files) await writeFile(join(to, name), bytes);
await writeFile(pinned, manifest);
await writeFile(server, manifest);
console.log("Pinned", ids.size, "Orbit Living props");
