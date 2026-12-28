// Run against the sibling debug server. No production rooms or credentials.
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

await withRoomServer(async ({ url, origin }) => {
  const life = "1/academy/life";
  const visitors = [];
  function visitor(room) {
    const socket = io(url, { forceNew: true, extraHeaders: { Origin: origin }, transports: ["websocket"] });
    const frames = [];
    const peer = { socket, frames, room: "" };
    socket.on("presence ready", ({ roomId }) => {
      peer.room = roomId;
    });
    socket.on("life frame", (frame) => frames.push(frame));
    socket.emit("join-space", room);
    visitors.push(peer);
    return peer;
  }
  try {
    const a = visitor(life),
      outsider = visitor("1/academy/math");
    await until("first frame", () => a.frames.length >= 2 && outsider.room === "1/academy/math");
    const b = visitor(life);
    await until("second arrival", () => b.frames.length > 0);
    const glider = { tool: "glider", x: 2, z: 5, turns: 1 };
    outsider.socket.emit("life place", { ...glider, x: 45 });
    a.socket.emit("life place", { ...glider, x: 64 });
    a.socket.emit("life place", { ...glider, by: "forged" });
    a.socket.emit("life place", { ...glider, tool: "erase" });
    b.socket.emit("life place", { ...glider, tool: "ship", x: 24 });
    a.socket.emit("life place", glider);
    const drops = (p) => p.frames.flatMap((frame) => frame.drops);
    await until("two contributions", () => drops(a).length >= 2 && drops(b).length >= 2);
    assert.deepEqual(
      drops(a)
        .map((d) => d.x)
        .sort((x, y) => x - y),
      [2, 24],
    );
    assert.deepEqual(drops(a), drops(b));
    for (const frame of b.frames.slice(0, -1)) {
      assert.deepEqual(
        frame,
        a.frames.find((f) => f.generation === frame.generation),
      );
    }
    assert.equal(outsider.frames.length, 0);
    b.socket.emit("join-space", "1/academy/math");
    await until("leaving Life", () => b.room === "1/academy/math");
    const end = b.frames.length,
      latest = a.frames.length;
    b.socket.emit("life place", glider);
    await until("continuing simulation", () => a.frames.length >= latest + 2);
    assert.equal(b.frames.length, end);
    assert.equal(drops(a).length, 2);
    console.log("PASS shared frames, late arrival, simultaneous drops, room isolation and invalid inputs");
  } finally {
    for (const p of visitors) p.socket.disconnect();
  }
});
