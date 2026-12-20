import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "vite";
import { STARTER_COURSE } from "../../src/features/world-builder/starterCourse.ts";
import { withRoomServer } from "./room-server.mjs";

// One reviewed route, fresh browser build and disposable Rust storage.
export function withGuestCourse(run, guestRooms = "1@1") {
  return withRoomServer(async ({ dir, url }) => {
    // Exercise relative same-origin hosting, ignoring the developer's .env.
    process.env.VITE_SOCKET_URL = "";
    process.env.VITE_SPACE_GUEST_ROOMS = guestRooms;
    const outDir = join(dir, "static");
    await build({ mode: "guest", build: { outDir }, logLevel: "error" });
    await mkdir(join(dir, "data/rooms"), { recursive: true });
    await writeFile(join(dir, "data/rooms/1.json"), JSON.stringify({
      revision: 1, state: { ...STARTER_COURSE.state, updatedAt: 1 },
    }));
    await run({ url, outDir });
  }, { guestRooms });
}
