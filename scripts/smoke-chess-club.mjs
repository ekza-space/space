// Run with the sibling Rust server built in debug mode.
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { withRoomServer, until } from "./testing/room-server.mjs";

await withRoomServer(
  async ({ url, origin }) => {
    const clients = [];
    const join = async () => {
      const socket = io(url + "/chess", {
        forceNew: true,
        reconnection: false,
        extraHeaders: { Origin: origin },
      });
      const user = { socket, revision: -1, tables: [], errors: [] };
      clients.push(user);
      socket.on("reject", (e) => user.errors.push(e));
      socket.on("club", (s) => {
        if (s.revision > user.revision) Object.assign(user, s);
      });
      await until("fresh chess snapshot", () => user.revision !== -1);
      return user;
    };
    const act = (u, kind, table, extra = {}) => u.socket.emit("act", { kind, table, ...extra });
    const sit = (u, table, name) => act(u, "sit", table, { name });
    const move = (u, table, ply, uci) => act(u, "move", table, { ply, uci });
    try {
      const [a, b, c, d, watch] = await Promise.all(Array.from({ length: 5 }, join));
      sit(a, 0, "Лиза");
      await until("white seat", () => watch.tables.length === 1);
      const id = watch.tables[0].id;
      sit(b, id, "Ваня");
      sit(c, 0, "Саша");
      await until("second table", () => watch.tables.length === 2 && watch.tables[0].black);
      const other = watch.tables[1].id;
      sit(d, other, "Катя");
      await until("two live games", () => watch.tables[1].black);
      move(watch, id, 0, "e2e4");
      move(b, id, 0, "e2e4");
      move(a, id, 0, "e2e5");
      await until("illegal requests", () => a.errors.length && b.errors.length && watch.errors.length);
      assert.deepEqual([watch.errors[0], b.errors[0], a.errors[0]], ["seat", "turn", "illegal"]);
      move(a, id, 0, "f2f3");
      move(c, other, 0, "d2d4");
      await until("both first moves", () => watch.tables.every((t) => t.ply === 1));
      assert.notEqual(watch.tables[0].fen, watch.tables[1].fen);
      for (const [u, ply, uci] of [
        [b, 1, "e7e5"],
        [a, 2, "g2g4"],
        [b, 3, "d8h4"],
      ]) {
        move(u, id, ply, uci);
        await until(uci, () => watch.tables[0].ply === ply + 1);
      }
      await until("all see mate", () => clients.every((u) => u.tables[0].result === "blackMate"));
      assert.equal(watch.tables[1].ply, 1);
      c.socket.close();
      await until("disconnect forfeit", () => watch.tables[1].result === "whiteLeft");
      act(d, "leave", other);
      act(a, "leave", id);
      act(b, "leave", id);
      await until("no ghost seats", () => !watch.tables.length);
    } finally {
      clients.forEach((u) => u.socket.disconnect());
    }
  },
  { solo: true },
);

await withRoomServer(
  async ({ url, origin }) => {
    const socket = io(url + "/chess", {
      path: "/guest/socket.io",
      reconnection: false,
      extraHeaders: { Origin: origin },
    });
    try {
      let refused = false;
      socket.on("connect_error", () => (refused = true));
      await until("guest build rejects club", () => refused);
      assert.equal(socket.connected, false);
    } finally {
      socket.disconnect();
    }
  },
  { solo: true, guestRooms: "1@0,2@1,3@2" },
);
console.log("Chess club passed. Two games, one spectator, guest exclusion and disconnect cleanup.");
