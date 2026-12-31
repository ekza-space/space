// Run from the Space repository root with 'node scripts/smoke-room-presence.mjs' after building the
// sibling ekza-rust-server debug binary. Optionally pass a local binary path.
// No deployment, wallet, .env file, live RPC or precompiled client tests needed.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { loadClient, until, withRoomServer } from "./testing/room-server.mjs";

async function exercise(client, url, origin, transport, dir) {
  const { bindRoomPresence, createMovementPublisherState, advanceMovementPublisher, events } = client;
  const guests = [];

  function guest(name, token = randomUUID()) {
    const socket = io(url, {
      forceNew: true, autoConnect: false, transports: [transport], upgrade: false,
      extraHeaders: { Origin: origin }, reconnectionDelay: 150, randomizationFactor: 0,
    });
    let claim = 0;
    let publisher = createMovementPublisherState();
    let binding;
    const user = {
      socket, name, token, clients: {}, status: "connecting", error: null, snapshots: [],
      enter(roomId) {
        binding?.dispose();
        binding = bindRoomPresence({
          socket, roomId, presenceToken: token, nextClaim: () => ++claim,
          status: (s) => { user.status = s; },
          clients: (c) => { user.clients = c; },
          error: (e) => { user.error = e; },
        });
      },
      move(x, rotationY = 0.5, sprint = false) {
        const { state, payload } = advanceMovementPublisher(publisher, {
          socketId: socket.id, sessionId: String(claim), now: performance.now(), sentAt: Date.now(),
          pose: { position: [x, 1, -3], rotationY, sprint },
        });
        publisher = state;
        assert.ok(payload);
        socket.emit(events.move, payload);
      },
      close() { binding?.dispose(); socket.disconnect(); },
    };
    guests.push(user);
    socket.on("connect", () => socket.emit(events.setUserData, {
      nickname: name, avatar: "", presenceToken: token,
    }));
    socket.on(events.roomProgramState, state => user.snapshots.push(state));
    user.enter("1");
    socket.connect();
    return user;
  }

  function sees(a, b) {
    const ids = Object.keys(a.clients);
    return a.status === "online" && ids.length === 1 && ids[0] === b.socket.id &&
      a.clients[ids[0]].nickname === b.name;
  }
  function paired(a, b) {
    return until("exactly one remote guest on both sides", () => sees(a, b) && sees(b, a));
  }
  async function move(a, b, x) {
    a.move(x);
    await until("movement from " + a.name, () => b.clients[a.socket.id]?.motion?.position[0] === x);
    assert.deepEqual(b.clients[a.socket.id].motion, { position: [x, 1, -3], rotation: 0.5 });
  }

  try {
    const a = guest("Alpha");
    await until("first guest to join", () => a.status === "online");
    const b = guest("Beta");
    await paired(a, b);
    for (const user of [a, b]) assert.equal(user.socket.io.engine.transport.name, transport);
    const chat = [];
    b.socket.on(events.chatMessage, message => chat.push(message));
    a.socket.emit(events.chatMessage, "Hello from an earlier client");
    a.socket.emit(events.chatMessage, { message: "Hello again", nickname: "Spoof" });
    await until("legacy chat with no callback", () => chat.length === 2);
    assert.deepEqual(chat.map(e => e.message).sort(), ["Hello again", "Hello from an earlier client"]);
    assert.ok(chat.every(e => e.nickname === a.name && e.id === a.socket.id && e.roomId === "1"));
    assert.notEqual(chat[0].messageId, chat[1].messageId);
    const rejection = await a.socket.timeout(3_000).emitWithAck(events.chatMessage, { message: "   " });
    assert.deepEqual(rejection, { ok: false, error: "invalid_message" });
    await move(a, b, 2);
    await move(b, a, 5);
    await delay(60);
    a.move(3, 0.5, true);
    await until("sprint reaches other players", () => b.clients[a.socket.id]?.motion?.sprint === true);
    await delay(60);
    a.move(2, 1.25);
    const still = () => {
      const pose = b.clients[a.socket.id]?.motion;
      return pose?.rotation === 1.25 && pose.position[0] === 2;
    };
    await until("final rotation after stopping", still);
    assert.equal(b.clients[a.socket.id].motion.sprint, undefined);

    b.enter("2");
    await until("guests in separate rooms", () => b.status === "online" &&
      !Object.keys(a.clients).length && !Object.keys(b.clients).length);
    b.enter("1");
    await paired(a, b);
    assert.ok(still(), "room snapshot should include a stationary player");
    await move(b, a, 7);

    const previous = b.socket.id;
    b.socket.io.engine.close(); // Trigger Socket.IO's actual reconnect flow.
    await until("new socket ID", () => b.socket.connected && b.socket.id !== previous);
    await paired(a, b);
    assert.ok(still(), "reconnect should restore the stationary player");
    await move(b, a, 9);

    const tab = guest(b.name, b.token);
    await until("duplicate tab eviction", () => b.status === "superseded");
    await paired(a, tab);
    assert.deepEqual(b.clients, {});
    await move(tab, a, 11);

    const world = guest("Explorer");
    await until("new guest in hall", () => world.status === "online" && Object.keys(a.clients).length === 2);
    world.enter("1/world/3");
    await paired(a, tab);
    await until("game join", () => world.status === "online" && !Object.keys(world.clients).length);
    const denied = [];
    world.socket.on(events.roomError, e => denied.push(e));
    world.socket.emit(events.requestRoomProgram, { roomId: "1" });
    await until("no hall program access from game", () => denied.some(e => e.roomId === "1" && e.code === "forbidden"));
    const before = world.snapshots.length;
    a.enter("1/world/3");
    await paired(a, world);
    assert.equal(a.clients[world.socket.id].position, undefined, "no pose inherited from hall");
    assert.equal(world.clients[a.socket.id].position, undefined);
    await move(world, a, 12);
    await move(a, world, 13);
    assert.equal(world.snapshots.length, before);
    assert.deepEqual(tab.clients, {});
    for (const other of ["1/world/2", "2/world/3"]) {
      world.enter(other);
      await until("other instance " + other, () => world.status === "online" &&
        !Object.keys(a.clients).length && !Object.keys(world.clients).length);
    }
    world.enter("1/world/3");
    await paired(a, world);
    assert.equal(world.clients[a.socket.id].motion.position[0], 13);
    world.enter("5/world/3");
    await until("unknown base space rejected", () => world.status === "failed");
    assert.equal(world.error.code, "invalid_room");
    a.enter("1");
    await paired(a, tab);
    console.log("PASS", transport, "world rosters, movement, isolation and parent program access");

    // Verify that a corrupt file cannot produce a successful guest claim.
    const badRoom = transport === "websocket" ? "3" : "4";
    const path = join(dir, "data/rooms", badRoom + ".json");
    await writeFile(path, "{truncated");
    tab.enter(badRoom);
    await until("storage error on join", () => tab.status === "failed");
    assert.equal(tab.error?.code, "storage_failed");
    assert.ok(tab.error?.claimId);
    assert.ok(!tab.snapshots.some(s => s.roomId === badRoom));
    assert.equal(await readFile(path, "utf8"), "{truncated");
    const saved = {
      id: "saved", kind: "cube", label: "Platform", color: "#445566",
      position: [3, 1, -2], scale: [5, 1, 5], rotation: [0, 0, 0],
    };
    await writeFile(path, JSON.stringify({
      revision: 42, state: { version: 2, environmentId: "studio-grid", objects: [saved], updatedAt: 1 },
    }));
    tab.enter(badRoom);
    await until("repaired room snapshot", () => tab.status === "online" &&
      tab.snapshots.some(s => s.roomId === badRoom && s.serverRevision === 42));
    const restored = tab.snapshots.find(s => s.roomId === badRoom && s.serverRevision === 42);
    assert.equal(restored.state.objects[0].id, saved.id);
    assert.deepEqual(restored.state.objects[0].position, saved.position);
    console.log("PASS", transport, "presence, legacy chat, movement, switch, reconnect, tab eviction, storage recovery");
  } catch (error) {
    console.error(transport, guests.map(({ name, status, clients, error }) => ({
      name, status, peers: Object.keys(clients), error,
    })));
    throw error;
  } finally {
    for (const user of guests) user.close();
  }
}

await withRoomServer(async ({ dir, url, origin }) => {
  const client = await loadClient(dir);
  // A Node Socket.IO client does not enforce browser CORS. Check both the
  // preflight and actual response separately, including duplicate headers.
  for (const method of ["OPTIONS", "GET"]) {
    const headers = { Origin: origin };
    if (method === "OPTIONS") headers["Access-Control-Request-Method"] = "POST";
    const response = await fetch(url + "/socket.io/?EIO=4&transport=polling", { method, headers });
    assert.ok(response.ok, method + " polling handshake");
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    await response.text();
  }
  console.log("PASS one CORS origin on local preflight and polling handshake");
  for (const transport of ["websocket", "polling"]) await exercise(client, url, origin, transport, dir);
}, { executable: process.argv[2] });
