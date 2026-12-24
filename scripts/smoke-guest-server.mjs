// Two clients on a disposable guest process. Exercise the Socket.IO surface
// directly so a UI that merely hides an action cannot make this test pass.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

const path = "/guest/socket.io";
const avatar = "/avatars/defaults/astronaut.glb";
const marker = "private-guest-test";

function peer(url, transport) {
  const socket = io(url, {
    path, transports: [transport], forceNew: true, reconnection: false,
    autoConnect: false, extraHeaders: { Origin: url },
  });
  const messages = [];
  socket.onAny((event, payload) => messages.push({ event, payload }));
  socket.connect();
  return {
    socket, messages,
    all: event => messages.filter(m => m.event === event).map(m => m.payload),
    join: (roomId, claimId) => socket.emit("join-space", { roomId, claimId, compactMoves: true }),
  };
}

await withRoomServer(async ({ dir, url }) => {
  const root = join(dir, "data/rooms");
  await mkdir(root, { recursive: true });
  const state = {
    version: 3, environmentId: "studio-grid", updatedAt: 1,
    objects: [{
      id: marker, label: marker, kind: "cube", color: "#abc", physics: "spawn",
      position: [8, 0, -4], rotation: [0, 0, 0], scale: [8, 1, 8],
      linkUrl: "https://example.invalid/" + marker, modelFileName: marker,
    }],
  };
  const record = JSON.stringify({ revision: 1, updated_by: marker, state });
  const file = join(root, "2.json");
  await writeFile(file, record);
  await writeFile(join(root, "3.json"), record); // Wrong revision.
  await writeFile(join(root, "4.json"), record); // Unlisted.
  const polling = "/?EIO=4&transport=polling";
  const denied = await fetch(url + path + polling, { headers: { Origin: "https://example.invalid" } });
  assert.equal(denied.status, 403);
  const normal = await fetch(url + "/socket.io" + polling, { headers: { Origin: url } });
  assert.notEqual(normal.status, 200, "normal endpoint must not be listening");
  const a = peer(url, "websocket");
  const b = peer(url, "polling");
  try {
    await until("guest transports", () => a.socket.connected && b.socket.connected);
    a.socket.emit("set user data", { nickname: marker, avatar, avatarHeightScale: 2 });
    a.join("2", 1);
    await until("first guest", () => a.all("room access").length);
    b.join("2", 1);
    await until("second guest", () => b.all("room access").length);
    for (const p of [a, b]) {
      assert.equal(p.all("room access")[0].canEdit, false);
      const program = p.all("room program state")[0];
      assert.equal(program.maxWriterVersion, 0);
      assert.equal(program.serverRevision, 1);
      assert.equal(program.state.objects[0].physics, "spawn");
      assert.equal(program.state.objects[0].linkUrl, undefined);
    }
    // Client B deliberately joined without sending any profile.
    const newcomer = b.all("existing clients")[0][b.socket.id];
    assert.equal(newcomer.nickname, "Guest");
    assert.equal(newcomer.avatar, "/avatars/defaults/orbit.glb");
    await until("immediate peer visibility", () => a.all("new user").some(u => u.id === b.socket.id));
    // The first profile and join can run in either order. The chosen
    // avatar may arrive immediately or as an update after the snapshot.
    const appearance = () => b.all("new user").findLast(u => u.id === a.socket.id)?.userData
      ?? b.all("existing clients")[0][a.socket.id];
    await until("selected profile", () => appearance().avatar === avatar);
    const existing = appearance();
    assert.equal(existing.nickname, "Guest");
    assert.equal(existing.avatar, avatar);
    assert.equal(existing.avatarHeightScale, undefined);
    a.socket.emit("set user data", { nickname: marker, avatar: "https://example.invalid/" + marker });
    await until("profile projection", () => appearance().avatar === "/avatars/defaults/orbit.glb");
    const changed = b.all("new user").at(-1).userData;
    assert.equal(changed.avatar, "/avatars/defaults/orbit.glb");
    assert.equal(changed.nickname, "Guest");

    a.socket.emit("chat message", { roomId: "2", message: marker });
    a.socket.emit("ekza request", { type: "catalogue" });
    a.socket.emit("auth", { pubkey: marker, signature: marker });
    a.socket.emit("room program update", { roomId: "2", writerVersion: 3, state, serverRevision: 1 });
    a.socket.emit("move", { position: [8, 2, -4], rotation: 0 });
    await until("peer movement", () => b.all("move").some(p => p.position[0] === 8));
    a.socket.emit("request room program", { roomId: "2" });
    await until("read-only revision", () => a.all("room program state").length === 2);
    assert.equal(a.all("room program state")[1].serverRevision, 1);
    assert.equal(a.all("room error").length, 0);
    a.join("3", 2);
    await until("revision refusal", () => a.all("room error").some(e => e.claimId === 2 && e.code === "forbidden"));
    a.join("4", 3);
    await until("unlisted refusal", () => a.all("room error").some(e => e.claimId === 3 && e.code === "invalid_room"));
    a.join("2/world/3", 4);
    await until("worlds are excluded from reviewed rooms", () =>
      a.all("room error").some(e => e.claimId === 4 && e.code === "invalid_room"));
    await until("departed from prior room", () => b.all("delete").includes(a.socket.id));
    await delay(250);
    assert.equal(a.all("room program state").length, 2);
    assert.equal(a.all("presence ready").length, 1);
    for (const p of [a, b]) {
      assert.ok(!JSON.stringify(p.messages).includes(marker));
      for (const name of ["chat message", "auth nonce", "auth result", "ekza response"]) {
        assert.equal(p.all(name).length, 0, name);
      }
    }
    assert.equal(await readFile(file, "utf8"), record);
    console.log("PASS isolated guest endpoint, polling + websocket, anonymous profiles, read-only snapshots, movement and review gates");
  } finally {
    a.socket.disconnect();
    b.socket.disconnect();
  }
}, { guestRooms: "1@0,2@1,3@2" });
