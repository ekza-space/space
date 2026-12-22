// Mixed legacy and opt-in clients on one local server. Count the actual
// Engine.IO message bytes before WebSocket framing, compression or TLS.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setMaxListeners } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { loadClient, until, withRoomServer } from "./testing/room-server.mjs";

const rounds = 40;
const avatar = "/avatars/defaults/astronaut.glb";
const settings = { avatar, avatarHeightScale: undefined };

function connect({ events, bindRoomPresence }, url, origin, index) {
  const socket = io(url, {
    forceNew: true, autoConnect: false, transports: ["websocket"],
    extraHeaders: { Origin: origin }, reconnectionDelay: 100, randomizationFactor: 0,
  });
  const profile = { ...settings, nickname: "Player-" + index, presenceToken: randomUUID() };
  const compact = index % 2 === 0;
  let binding;
  let claim = 0;
  const user = {
    socket, profile, compact, status: "connecting", clients: {}, room: "", snapshot: null,
    rosterChanges: 0, received: 0, bytes: 0, invalid: 0, self: 0,
    enter(roomId) {
      binding?.dispose();
      user.room = roomId;
      user.snapshot = null;
      binding = bindRoomPresence({
        socket, roomId, compactMoves: compact, presenceToken: profile.presenceToken,
        nextClaim: () => ++claim,
        status: (value) => { user.status = value; },
        clients(value) { user.clients = value; user.rosterChanges++; },
        error(error) { if (error) throw new Error("Room failed: " + error.code); },
      });
    },
    close() { binding?.dispose(); socket.disconnect(); },
  };
  socket.on("connect", () => {
    socket.emit(events.setUserData, profile);
    socket.io.engine.on("packet", ({ type, data }) => {
      if (type !== "message" || typeof data !== "string" || !data.startsWith('2["move",')) return;
      user.bytes += 1 + Buffer.byteLength(data);
    });
  });
  socket.on(events.roomProgramState, (state) => { user.snapshot = state; });
  socket.on(events.move, (move) => {
    const hasAppearance = "avatar" in move || "nickname" in move || "avatarHeightScale" in move;
    if (compact ? hasAppearance : !("avatar" in move && "nickname" in move)) user.invalid++;
    if (move.id === socket.id) user.self++;
    user.received++;
  });
  user.enter("1");
  socket.connect();
  return user;
}

function settled(users) {
  return users.every(user => {
    const peers = users.filter(peer => peer !== user && peer.room === user.room);
    return user.status === "online" && user.snapshot?.roomId === user.room &&
      user.snapshot.serverRevision === 1 && user.snapshot.state.objects.length === 200 &&
      Object.keys(user.clients).length === peers.length && peers.every(peer => {
        const remote = user.clients[peer.socket.id];
        return remote?.nickname === peer.profile.nickname && remote?.avatar === peer.profile.avatar;
      });
  });
}

async function measure(client, users) {
  const peers = users.length - 1;
  const before = users.map(u => u.rosterChanges);
  const publishers = users.map(() => client.createMovementPublisherState());
  for (let tick = 1; tick <= rounds; tick++) {
    for (const [index, user] of users.entries()) {
      const { state, payload } = client.advanceMovementPublisher(publishers[index], {
        socketId: user.socket.id, now: tick * 50, sentAt: Date.now(),
        pose: { position: [tick, 1, index], rotationY: tick / 20 },
      });
      publishers[index] = state;
      assert.ok(payload);
      user.socket.emit(client.events.move, payload);
    }
    await delay(50);
  }
  await until("complete movement fan-out", () => users.every(user =>
    user.received >= (user.compact ? peers : users.length) * rounds
  ));
  const bytes = [0, 0];
  for (const [i, user] of users.entries()) {
    assert.equal(user.received, (user.compact ? peers : users.length) * rounds);
    assert.equal(user.invalid, 0, "wrong payload format");
    assert.equal(user.self, user.compact ? 0 : rounds);
    assert.equal(user.rosterChanges, before[i], "pose packets must not replace the React roster");
    for (const peer of Object.values(user.clients)) {
      assert.equal(peer.motion.position[0], rounds);
      assert.equal(peer.motion.rotation, rounds / 20);
      assert.equal(peer.avatar, avatar);
      assert.equal(peer.avatarHeightScale, settings.avatarHeightScale);
    }
    bytes[Number(user.compact)] += user.bytes;
  }
  const [full, compact] = bytes.map(n => Math.round(n / (users.length / 2)));
  assert.ok(full > 0 && compact > 0 && compact < full);
  console.log("PASS", users.length, "players,", rounds, "updates each, bytes per receiver",
    { full, compact, reduction: Math.round(100 * (1 - compact / full)) + "%" });
}

async function exercise(client, url, origin, count) {
  const users = Array.from({ length: count }, (_, i) => connect(client, url, origin, i));
  try {
    await until("complete roster", () => settled(users));
    await measure(client, users);
    if (count !== 20) return;

    // A profile change must propagate without requiring another move.
    const owner = users[0];
    Object.assign(owner.profile, { nickname: "Renamed", avatar: "/avatars/defaults/orbit.glb", avatarHeightScale: undefined });
    owner.socket.emit(client.events.setUserData, owner.profile);
    await until("updated avatar", () => settled(users));
    for (const user of users.slice(1)) assert.equal(user.clients[owner.socket.id].avatarHeightScale, undefined);

    let slowest = 0;
    for (const user of users.slice(0, 10)) {
      const start = performance.now();
      const id = user.socket.id;
      user.snapshot = null;
      user.socket.io.engine.close();
      await until("rejoined without ghosts", () => user.socket.connected && user.socket.id !== id && settled(users));
      slowest = Math.max(slowest, performance.now() - start);
    }
    for (const user of users.slice(0, 10)) {
      user.enter("2");
      await until("separate rooms", () => settled(users));
      const before = user.received;
      // Exercise the independent server-driven movement path while apart.
      users[19].socket.emit("goto", { position: [30, 1, 19], speed: 50 });
      await until("server motion arrived", () => users[18].clients[users[19].socket.id]?.motion?.position[0] === 30);
      assert.equal(user.received, before, "a departed socket received movement from the old room");
      user.enter("1");
      await until("returned to lobby", () => settled(users));
      users[19].socket.emit("goto", { position: [40, 1, 19], speed: 50 });
      await until("restored movement subscription", () => user.clients[users[19].socket.id]?.motion?.position[0] === 40);
    }
    assert.ok(users.every(u => u.invalid === 0));
    console.log("PASS profile swap, 10 reconnects, 20 room transitions, no stale subscriptions. Slowest reconnect",
      Math.round(slowest), "ms on loopback");
  } finally {
    for (const user of users) user.close();
  }
}

await withRoomServer(async ({ dir, url, origin }) => {
  const client = await loadClient(dir);
  setMaxListeners(24, window, document);
  const rooms = join(dir, "data/rooms");
  await mkdir(rooms, { recursive: true });
  const objects = Array.from({ length: 200 }, (_, i) => ({
    id: "p" + i, kind: "cube", label: "Platform", color: "#ffaaaa",
    position: [i, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
  }));
  const seed = JSON.stringify({ revision: 1, state: { version: 2, environmentId: "studio-grid", objects, updatedAt: 1 } });
  for (const id of [1, 2]) await writeFile(join(rooms, id + ".json"), seed);
  await exercise(client, url, origin, 10);
  await exercise(client, url, origin, 20);
});
