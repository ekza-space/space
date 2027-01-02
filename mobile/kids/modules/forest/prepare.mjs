import { readFile, rm, stat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

// Use only an explicitly selected, trusted local exporter. Never fetch private
// sources, tokens or game data at runtime. A missing release module is fatal.
export async function prepareForest(directory, root, basic) {
  const folder = join(directory, "kids");
  if (basic) {
    await rm(folder, { recursive: true, force: true });
    return;
  }
  if (!root) throw Error("Set EKZA_FOREST_PIANO to a trusted Forest Piano package, or pass --basic-piano for a public demo.");
  const { exportForest } = await import(pathToFileURL(resolve(root, "export.mjs")).href);
  const manifest = await exportForest({ build, directory });
  if (manifest.protocol !== 1 || !(manifest.songs >= 24)) throw Error("Incomplete Forest Piano package");
  for (const asset of ["forest.css", "forest.js", "NOTICE.txt", "meadow.webp", "forest.webp", "animals.webp", "friends.webp", "friends-2.webp", "friends-3.webp", "friends-4.webp"]) {
    if (!(await stat(join(folder,asset))).size) throw Error("Empty " + asset);
  }
  const css = await readFile(join(folder, "forest.css"), "utf8");
  if (/@import|url\(\s*["']?(?:https?:|\/\/)/i.test(css)) throw Error("External Forest Piano resource");
  console.log("Forest Piano · protocol", manifest.protocol, "· lessons", manifest.songs);
}
