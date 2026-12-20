// Run from core with 'node scripts/smoke-room-presence.mjs' after building the
// sibling ekza-rust-server debug binary. Optionally pass a local binary path.
// No deployment, wallet, .env file, live RPC or precompiled client tests needed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { io } from "socket.io-client";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const binary = resolve(process.argv[2] ?? join(root, "../ekza-rust-server/target/debug/server"));
const host = "127.0.0.1";
const require = createRequire(import.meta.url);

async function until(label, condition) {
  const stop = Date.now() + 5000;
  while (!condition()) {
    if (Date.now() >= stop) throw new Error("Timed out waiting for " + label);
    await delay(10);
  }
}

// Use the production presence, roster and movement modules without running Vite
// or reading its environment. The only browser surfaces needed are event targets.
async function loadClient(dir) {
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  const base = "features/realtime/";
  for (const name of ["realtime/protocol", base + "roster", base + "roomPresence", base + "movementPublisher"]) {
    const source = await readFile(join(root, "src", name + ".ts"), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const path = join(dir, name + ".js");
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, outputText);
  }
  return {
    ...require(join(dir, base + "roomPresence.js")),
    ...require(join(dir, base + "movementPublisher.js")),
    events: require(join(dir, "realtime/protocol.js")).REALTIME_EVENTS,
  };
}

async function listen(server) {
  server.listen(0, host);
  await once(server, "listening");
  return server.address().port;
}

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
      move(x, rotationY = 0.5) {
        const { state, payload } = advanceMovementPublisher(publisher, {
          socketId: socket.id, sessionId: String(claim), now: performance.now(), sentAt: Date.now(),
          pose: { position: [x, 1, -3], rotationY },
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
    await move(a, b, 2);
    await move(b, a, 5);
    await delay(60);
    a.move(2, 1.25);
    const still = () => {
      const pose = b.clients[a.socket.id]?.motion;
      return pose?.rotation === 1.25 && pose.position[0] === 2;
    };
    await until("final rotation after stopping", still);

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
    console.log("PASS", transport, "presence, movement, switch, reconnect, tab eviction, storage recovery");
  } catch (error) {
    console.error(transport, guests.map(({ name, status, clients, error }) => ({
      name, status, peers: Object.keys(clients), error,
    })));
    throw error;
  } finally {
    for (const user of guests) user.close();
  }
}

async function run() {
  await access(binary);
  const dir = await mkdtemp(join(tmpdir(), "ekza-presence-"));
  const methods = [];
  // The server reads total supply after the 8-byte discriminator and four public keys.
  const config = Buffer.alloc(8 + 4 * 32 + 8);
  config.writeUInt32LE(4, 8 + 4 * 32);
  const rpc = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const { id, method } = JSON.parse(body);
    methods.push(method);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", id, result: {
      value: { data: [config.toString("base64"), "base64"] },
    } }));
  });
  let server;
  let logs = "";
  const stop = () => server?.kill("SIGTERM");
  try {
    const client = await loadClient(dir);
    const rpcPort = await listen(rpc);
    const origin = "http://" + host + ":" + rpcPort;
    const reservation = createServer();
    const port = await listen(reservation);
    await new Promise(resolve => reservation.close(resolve));
    const url = "http://" + host + ":" + port;
    await writeFile(join(dir, ".env"), ""); // Stop dotenvy walking up to parent directories.
    server = spawn(binary, [], {
      cwd: dir, stdio: ["ignore", "pipe", "pipe"],
      env: {
        HOST: host, PORT: String(port), CORS_ALLOWED_ORIGINS: origin,
        DATA_DIR: join(dir, "data"), STATIC_DIR: join(dir, "static"),
        SOLANA_RPC_URL: "http://" + host + ":" + rpcPort,
        SPACE_PROGRAM_ID: "11111111111111111111111111111111",
        MODERATOR_WALLETS: "", EKZA_REGISTRY_URL: "", RUST_LOG: "info",
      },
    });
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    for (const stream of [server.stdout, server.stderr]) stream.on("data", part => { logs += part; });
    await once(server, "spawn");
    await until("Rust server", () => logs.includes("server listening"));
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
    assert.deepEqual([...new Set(methods)], ["getAccountInfo"]);
  } catch (error) {
    if (logs) console.error(logs);
    throw error;
  } finally {
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      stop();
      const timeout = setTimeout(() => server.kill("SIGKILL"), 2000);
      await exited;
      clearTimeout(timeout);
    }
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    rpc.close();
    rpc.closeAllConnections();
    await rm(dir, { recursive: true, force: true });
  }
}

await run();
