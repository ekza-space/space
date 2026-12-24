// Real Socket.IO connections to a disposable server and its persistent data directory.
import assert from "node:assert/strict";
import { mkdir, readFile, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

await withRoomServer(async ({ dir, url, restart }) => {
  const file = join(dir, "data", "sandboxes", "1.json");
  const sockets = [];
  const island = "1/world/3";
  const cell = (x, y, z) => y * 1089 + (z + 16) * 33 + x + 16;
  const block = (x, value = 4) => ({ id: cell(x, 4, 1), from: 0, value });
  async function player(roomId = island, transport = "websocket") {
    const socket = io(url, { transports: [transport], extraHeaders: { Origin: url },
      autoConnect: false, reconnection: false, forceNew: true });
    sockets.push(socket);
    const changes = [];
    let ready = false;
    socket.on("sandbox block", data => changes.push(data));
    socket.on("presence ready", e => { ready = e.roomId === roomId; });
    socket.on("connect", () => socket.emit("join-space", { roomId, claimId: 1 }));
    socket.connect();
    await until("guest in " + roomId, () => ready);
    return {
      changes,
      read: () => socket.timeout(3000).emitWithAck("sandbox sync"),
      edit: change => socket.timeout(3000).emitWithAck("sandbox edit", change),
    };
  }
  try {
    const a = await player();
    const b = await player(island, "polling");
    const observers = await Promise.all(["1", "1/world/1", "2/world/3"].map(room => player(room)));
    for (const outsider of observers) {
      assert.equal((await outsider.read()).error, "wrong_room");
      assert.equal((await outsider.edit(block(0))).error, "wrong_room");
    }
    assert.deepEqual(await a.read(), { version: 1, revision: 0, cells: {} });
    for (const bad of [block(1, 9), { ...block(1), id: cell(0, 4, 5) },
        { ...block(1), id: -1 }, { ...block(1), cells: {} }]) {
      assert.equal((await a.edit(bad)).error, "invalid_cell");
    }
    const pair = await Promise.all([a.edit(block(-1)), b.edit(block(1))]);
    assert.deepEqual(pair.map(p => p.revision).sort(), [1, 2]);
    const same = await Promise.all([a.edit(block(0, 2)), b.edit(block(0, 6))]);
    assert.equal(same.filter(p => p.error === "conflict").length, 1);
    const winner = same.find(p => p.revision === 3);
    assert.ok(winner);
    const hole = { id: cell(3, 3, 3), from: 5, value: 0 };
    assert.equal((await b.edit(hole)).revision, 4);
    await until("all deltas", () => a.changes.length + b.changes.length === 4);
    for (const outsider of observers) assert.deepEqual(outsider.changes, []);
    const saved = await a.read();
    assert.deepEqual(saved.cells, { [block(-1).id]: 4, [block(1).id]: 4, [block(0).id]: winner.value, [hole.id]: 0 });
    assert.deepEqual(await b.read(), saved);
    assert.deepEqual(JSON.parse(await readFile(file, "utf8")), saved);
    console.log("PASS guest edits, independent writers, collision, protected spawn, roster isolation");
    await mkdir(file + ".tmp");
    assert.equal((await a.edit(block(4))).error, "storage");
    await rmdir(file + ".tmp");
    assert.deepEqual(await b.read(), saved);
    assert.equal(a.changes.length + b.changes.length, 4);
    sockets.forEach(s => s.disconnect());
    await restart();
    const after = await player();
    assert.deepEqual(await after.read(), saved);
    assert.equal((await after.edit({ id: hole.id, from: 0, value: 5 })).revision, 5);
    assert.equal((await after.read()).cells[hole.id], undefined);
    console.log("PASS empty room, process restart, persisted holes, failed writes and terrain restoration");
    sockets.forEach(s => s.disconnect());
    await writeFile(file, "{truncated");
    await restart();
    const recovery = await player();
    assert.equal((await recovery.read()).error, "storage");
    assert.equal((await recovery.edit(block(2))).error, "storage");
    assert.equal(await readFile(file, "utf8"), "{truncated");
    await writeFile(file, JSON.stringify(saved));
    assert.deepEqual(await recovery.read(), saved);
    console.log("PASS damaged file stays intact and recovers in place");
  } finally {
    sockets.forEach(s => s.disconnect());
  }
});
