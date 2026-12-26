// Isolated directory and worker, both with real transports and disposable data.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

const worker = resolve("../ekza-rust-server/target/debug/arena_node");
const game = { game: "nightshift", program: "nightshift-v1" };
const config = {
  node: "east",
  games: {
    nightshift: {
      program: game.program,
      capacity: 4,
      nodes: { east: "local" },
      storage: { database: "events", tables: ["daily"] },
    },
  },
};
const prepareData = async (dir) => {
  await mkdir(join(dir, "data"));
  await writeFile(join(dir, "data/arena.json"), JSON.stringify(config));
};
await withRoomServer(
  async (east) => {
    await withRoomServer(
      async (main) => {
        const peers = [];
        async function connect(endpoint) {
          const s = io(endpoint.url + "/arena", {
            forceNew: true,
            reconnection: false,
            transports: ["websocket"],
            extraHeaders: { Origin: endpoint.origin },
          });
          peers.push(s);
          const p = { s };
          for (const key of ["arena online", "ticket", "arena", "route", "failure"])
            s.on(key, (data) => (p[key] = data));
          await until("arena ready", () => p["arena online"] === 1);
          return p;
        }
        async function locate(mode, node) {
          const p = await connect(main);
          p.s.emit("locate", { ...game, private: mode === "private", node });
          await until("route", () => p.route || p.failure);
          assert(!p.failure);
          return p.route;
        }
        async function joinRoom(mode, node, code) {
          const route = await locate(mode, node);
          const dest = route.origin === "local" ? main : east;
          assert.equal(route.origin, dest === main ? "local" : east.url);
          const p = await connect(dest);
          p.s.emit("join", { ...game, mode, node: route.node, name: "Test", code });
          await until("room", () => p.arena || p.failure);
          assert(!p.failure);
          return p;
        }
        try {
          const owner = await joinRoom("private");
          const env = { DATA_DIR: join(main.dir, "data") };
          const result = spawnSync(worker, ["configure", "nightshift"], {
            env,
            input: "\n\nmain=local,east=" + east.url + "\nmain\nsecond-db\ndaily\nyes\n",
            encoding: "utf8",
          });
          assert.equal(result.status, 0, result.stderr);
          const list = spawnSync(worker, ["list"], { env, encoding: "utf8" });
          assert.deepEqual(JSON.parse(list.stdout).games.nightshift.storage, {
            database: "second-db",
            tables: ["daily"],
          });
          await delay(2250);
          assert.equal((await locate("quick")).node, "east");
          assert.equal((await locate("private")).node, "east");
          await joinRoom("join", "main", owner.ticket.code);
          await until("original lobby still reachable", () => owner.arena.seats.filter(Boolean).length === 2);
          const first = await joinRoom("quick");
          const second = await joinRoom("quick");
          assert.equal(first.ticket.code, second.ticket.code);
          assert.notEqual(first.ticket.code, owner.ticket.code);
          const health = await (await fetch(east.url + "/health")).json();
          assert.equal(health.node, "east");
          assert.equal(health.rooms, 1);
          assert.equal(health.players, 2);
          await writeFile(join(main.dir, "data/arena.json"), "{");
          await delay(2250);
          assert.equal((await locate("quick")).node, "east");
          console.log(
            "PASS interactive configuration, route change, two live workers, old invitations, grouping, metrics and invalid config fallback",
          );
        } finally {
          peers.forEach((s) => s.disconnect());
        }
      },
      { solo: true },
    );
  },
  { executable: worker, solo: true, prepareData },
);
