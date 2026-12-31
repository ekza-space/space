// The embedding origin is trusted, so only unpack an explicitly reviewed
// release. Check the cached files too, including scripts loaded by the frame.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";

const source = "4f0cb7e0543e0fa55df8fe7d798ce8fd91d0a9a5";
const archive =
  "https://github.com/o-moba/omoba-bevy/releases/download/space-browser-0.50.0-preview.1/omoba-space-browser-0.50.0-preview.1.tar.gz";
const archiveHash = "4d3e0d18846fb0daad98bc1eae8e4ab0ad6ff5e36715293af20873c635c57b4b";
const manifestHash = "fc1ffca007fce9eb2daa33161c40ed7bed3a54100fc6d3835b423361745df004";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

export async function verifyPractice(root) {
  if (!(await lstat(root)).isDirectory()) throw new Error("Expected an OMOBA package directory");
  const bytes = await readFile(join(root, "BUILD_INFO.json"));
  if (hash(bytes) !== manifestHash) throw new Error("Unrecognized OMOBA manifest");
  const game = JSON.parse(bytes);
  if (
    game.dirty ||
    game.commit !== source ||
    game.mode !== "local-practice" ||
    game.networked !== false ||
    game.ranked !== false ||
    game.ekzaGame !== 1
  )
    throw new Error("Expected the pinned offline OMOBA practice build");
  const expected = new Map(Object.entries(game.sha256));
  expected.set("BUILD_INFO.json", manifestHash);
  for (const file of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue;
    const path = join(file.parentPath ?? file.path, file.name);
    const name = relative(root, path).split(sep).join("/");
    if (!file.isFile() || !expected.has(name) || hash(await readFile(path)) !== expected.get(name))
      throw new Error("Unexpected OMOBA file " + name);
    expected.delete(name);
  }
  if (expected.size) throw new Error("Missing OMOBA files");
}

export function unpackPractice(bytes, dir) {
  if (hash(bytes) !== archiveHash) throw new Error("Unrecognized OMOBA download");
  execFileSync("tar", ["-xzf", "-", "-C", dir], { input: bytes });
}

export async function installPractice(root) {
  try {
    await lstat(root);
    return verifyPractice(root);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await mkdir(dirname(root), { recursive: true });
  const tmp = await mkdtemp(join(dirname(root), ".practice-"));
  try {
    const response = await fetch(archive, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error("OMOBA package download failed (" + response.status + ")");
    unpackPractice(new Uint8Array(await response.arrayBuffer()), tmp);
    await verifyPractice(tmp);
    await rename(tmp, root);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
