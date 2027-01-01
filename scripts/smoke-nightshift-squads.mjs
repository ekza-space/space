// Four real Socket.IO peers. Never runs against a public room or sends credentials.
import { io } from "socket.io-client";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { withRoomServer, until } from "./testing/room-server.mjs";
const nightshift = process.env.EKZA_NIGHTSHIFT_DIR || join(import.meta.dirname, "../../nightshift");
const rooms = process.env.EKZA_ROOM_SERVER_DIR || join(import.meta.dirname, "../../ekza-rust-server");
const game = { game: "nightshift", program: "nightshift-v1" };
const layout = await build({
  entryPoints: [join(nightshift, "src/features/nightshift/layout.ts")],
  bundle: true,
  format: "esm",
  write: false,
});
const { blocks } = await import(
  "data:text/javascript;base64," + Buffer.from(layout.outputFiles[0].contents).toString("base64")
);
const geometry = JSON.parse(await readFile(join(rooms, "src/arena/programs/nightshift/pier.json"), "utf8"));
assert.deepEqual(
  geometry,
  blocks.map(({ x, z, w, d, h }) => [x, z, w, d, h]),
);

await withRoomServer(
  async ({ dir, url, origin }) => {
    const all = [];
    const connect = async (name) => {
      const socket = io(url + "/arena", {
        forceNew: true,
        reconnection: false,
        extraHeaders: { Origin: origin },
        transports: ["websocket"],
      });
      const peer = { socket, name };
      all.push(peer);
      for (const key of ["arena online", "ticket", "arena", "route", "frame", "failure", "left"])
        socket.on(key, (data) => (peer[key] = data));
      await until("arena ready", () => peer["arena online"] === 1);
      return peer;
    };
    const enter = (p, mode, code, resume) =>
      p.socket.emit("join", { ...game, mode, code, resume, node: "main", name: p.name });
    const control = (p, kind) => p.socket.emit("control", { kind });
    try {
      const [a, b, c, d, other, fifth] = await Promise.all(
        ["Nova", "Alta", "Mira", "Kai", "Max", "Otto"].map(connect),
      );
      a.socket.emit("locate", { ...game, private: true });
      await until("arena route", () => a.route);
      assert.equal(a.route.origin, "local");
      enter(a, "private");
      await until("private seat", () => a.arena);
      const code = a.ticket.code;
      enter(other, "quick");
      await until("public room", () => other.arena);
      assert.notEqual(other.ticket.code, code);
      for (const p of [b, c, d]) {
        enter(p, "join", code);
        await until("joined", () => p.ticket);
      }
      await until("full lobby", () => a.arena.seats.every(Boolean));
      assert.deepEqual(
        [a, b, c, d].map((p) => p.ticket.slot),
        [0, 2, 1, 3],
      );
      assert(!JSON.stringify(b.arena).includes(a.ticket.resume));
      enter(fifth, "join", code);
      await until("capacity", () => fifth.failure === "full");
      control(a, "switch");
      await until("swap requested", () => b.arena.seats[0].swap);
      control(b, "switch");
      await until("consent", () => a.ticket.slot === 2 && b.ticket.slot === 0);
      for (const p of [a, b, c]) control(p, "ready");
      await until("three ready", () => d.arena.seats.filter((s) => s.ready).length === 3);
      assert.equal(b.arena.phase, "lobby");
      control(d, "ready");
      await until("four ready", () => a.frame?.state.countdown > 0);
      assert.equal(other.frame, undefined);
      const bad = { ...game, mode: "join", node: "main", code, resume: "bogus", name: "bad" };
      fifth.socket.emit("join", bad);
      await until("bad ticket", () => fifth.failure === "expired");
      const token = d.ticket.resume;
      d.socket.disconnect();
      await until("reserved seat", () => !a.arena.seats[3].online);
      const back = await connect("back");
      enter(back, "join", code, token);
      await until("reconnect", () => back.frame && a.arena.seats[3].online);
      assert.equal(back.ticket.slot, 3);
      assert.equal(back.arena.seats[3].name, "Kai");
      await until("live", () => a.frame.state.countdown === 0);
      b.socket.emit("input", { seq: 1, health: 0, score: [2, 0], x: 999, fire: true });
      const input = {
        seq: 2,
        walk: 1,
        strafe: 0,
        yaw: 0,
        pitch: 0,
        aim: false,
        sprint: true,
        weapon: 0,
        fire: true,
      };
      b.socket.emit("input", input);
      await until(
        "server movement and shots",
        () => a.frame.state.players[0].z < 18.6 && a.frame.state.players[0].mag[0] < 30,
      );
      assert.equal(a.frame.state.players[0].hp, 100);
      assert.deepEqual(a.frame.state.score, [0, 0]);
      control(a, "leave");
      await until("forfeit", () => b.arena.result?.reason === "left");
      assert.equal(b.arena.result.winner, 0);
      await until("result DB", () => existsSync(join(dir, "data/arena/nightshift.sqlite3")));
      control(c, "again");
      await until("rematch lobby", () => b.arena.phase === "lobby");
      enter(fifth, "join", code);
      await until("free slot", () => fifth.ticket?.slot === 2);
      const file = join(dir, "data/arena.json");
      const spec = {
        program: game.program,
        capacity: 4,
        nodes: { main: "local", east: "https://east.example" },
        drain: ["main"],
      };
      await writeFile(file, JSON.stringify({ node: "main", games: { nightshift: spec } }));
      await new Promise((resolve) => setTimeout(resolve, 2200));
      other.socket.emit("locate", { ...game, private: false });
      await until("new route", () => other.route?.node === "east");
      control(fifth, "ready");
      await until("old binding still running", () => b.arena.seats[2]?.ready);
      control(b, "ready");
      control(back, "ready");
      await until("second match", () => b.arena.phase === "match");
      const disconnected = Date.now();
      back.socket.disconnect();
      await until("slot held", () => b.arena.seats[3]?.online === false);
      const late = await connect("late");
      enter(late, "join", code);
      await until("no substitutes mid-match", () => late.failure === "started");
      await until("expired slot forfeits", () => b.arena.result?.reason === "left", 18500);
      assert(Date.now() - disconnected >= 14900);
      assert.equal(b.arena.seats[3], null);
      enter(late, "join", code, token);
      await until("old ticket revoked", () => late.failure === "expired");
      console.log(
        "Nightshift squads passed: map, 4 seats, swaps, private/quick isolation, ready, reconnect, timeout, authoritative simulation, results, rematch and live worker routes.",
      );
    } finally {
      all.forEach(({ socket }) => socket.disconnect());
    }
  },
  { solo: true, executable: join(rooms, "target/debug/server") },
);
