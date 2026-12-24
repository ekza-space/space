// Temporary loopback preview with the real room server and a local supply fixture.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { io } from "socket.io-client";
import { build } from "vite";
import { until, withRoomServer } from "./testing/room-server.mjs";

await withRoomServer(async ({ dir, url }) => {
  process.env.VITE_SOCKET_URL = url;
  const outDir = join(dir, "static");
  await build({ envDir: false, build: { outDir }, logLevel: "error" });
  // The static server would otherwise hand index.html to the analytics script tag.
  const insights = join(outDir, "_vercel/insights");
  await mkdir(insights, { recursive: true });
  await writeFile(join(insights, "script.js"), "// Local preview. No Vercel analytics.\n");
  const probe = io(url, { transports: ["websocket"], extraHeaders: { Origin: url } });
  try {
    let joined = false;
    probe.on("presence ready", (p) => {
      joined = p.roomId === "1/planet/1";
    });
    probe.emit("join-space", "1/planet/1");
    await until("planet studio", () => joined);
    const answer = await probe.timeout(3000).emitWithAck("planet request", {
      key: randomBytes(16).toString("hex"),
      action: { op: "list" },
    });
    assert.equal(answer.rooms?.length, 12);
  } finally {
    probe.disconnect();
  }
  console.log("Planet rooms · " + url + "/space/1#planets");
  console.log("Press Ctrl+C to close the local preview and remove its temporary rooms.");
  await new Promise((resolve) => {
    process.once("SIGTERM", resolve);
    process.once("SIGINT", resolve);
  });
});
