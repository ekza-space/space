// Loopback rehearsal with temporary room files and a mock supply RPC.
// No real wallet, account, persistent server data or external deployment.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { io } from "socket.io-client";
import { build } from "vite";
import { STARTER_COURSE } from "../src/features/world-builder/starterCourse.ts";
import { until, withRoomServer } from "./testing/room-server.mjs";

const guestRooms = "1@0,2@1";
await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  process.env.VITE_SPACE_GUEST_ROOMS = guestRooms;
  await build({ mode: "guest", build: { outDir: join(dir, "static") }, logLevel: "error" });
  await mkdir(join(dir, "data/rooms"), { recursive: true });
  await writeFile(join(dir, "data/rooms/2.json"), JSON.stringify({
    revision: 1, state: { ...STARTER_COURSE.state, updatedAt: Date.now() },
  }));

  // Verify the revision before offering a link to the preview.
  const probe = io(url, { path: "/guest/socket.io", transports: ["websocket"], extraHeaders: { Origin: url } });
  try {
    let snapshot;
    probe.on("room program state", data => { snapshot = data; });
    probe.emit("join-space", "2");
    await until("First Jump room", () => snapshot !== undefined);
    assert.equal(snapshot.maxWriterVersion, 0);
    assert.equal(snapshot.serverRevision, 1);
    assert.equal(snapshot.state.version, 3);
  } finally {
    probe.disconnect();
  }

  console.log("First Jump · " + url + "/space/2");
  console.log("Use WASD and Space. Jump left from the blue step to reach the gold platform.");
  console.log("Press Ctrl+C to stop and remove the temporary preview.");
  await new Promise(resolve => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
}, { guestRooms });
