import { execFileSync } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./room-server.mjs";

const sibling = name => join(import.meta.dirname, "../../..", name);
const rooms = process.env.EKZA_ROOM_SERVER_DIR || sibling("ekza-rust-server");
const catalog = process.env.EKZA_GAME_CATALOG_DIR || sibling("space-games");
const nightshift = process.env.EKZA_NIGHTSHIFT_DIR || sibling("nightshift");

// Build once. Refresh only verified catalog data while the same client is open.
export function withPortalServer(run, { repos = [], allowEmpty = false } = {}) {
  return withRoomServer(async ({ dir, url }) => {
    process.env.VITE_SOCKET_URL = url;
    const outDir = join(dir, "static");
    await build({
      envDir: false,
      define: { "import.meta.env.VITE_LOCAL_GAMES": JSON.stringify("1") },
      build: { outDir },
      logLevel: "error",
    });
    await mkdir(join(outDir, "games"), { recursive: true });
    await copyFile(join(catalog, "README.md"), join(outDir, "games/submission.txt"));
    const mirror = () => execFileSync(process.execPath, [
      join(catalog, "mirror.mjs"),
      ...[nightshift, ...repos].flatMap(path => ["--repo", path]),
      "--out", join(outDir, "games/mirror"),
    ], { stdio: "inherit" });
    mirror();
    await run({ url, mirror });
  }, { executable: join(rooms, "target/debug/server"), allowEmpty });
}
