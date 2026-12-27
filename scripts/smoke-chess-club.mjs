// Run with the sibling Rust server built in debug mode.
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { withRoomServer, until } from "./testing/room-server.mjs";

import { withAccounts } from "./testing/chess-accounts.mjs";

await withAccounts(
  async ({ url, origin, login, restart }) => {
    const clients = [];
    const join = async (name) => {
      const main = io(url, {
        forceNew: true,
        reconnection: false,
        extraHeaders: { Origin: origin },
      });
      const socket = main.io.socket("/chess");
      const user = { main, socket, revision: -1, tables: [], errors: [] };
      clients.push(user);
      socket.on("archive", (v) => (user.archive = v));
      socket.on("record", (v) => (user.record = v));
      socket.on("screen", (v) => (user.screen = v));
      socket.on("museum error", (v) => (user.reason = v));
      socket.on("reject", (e) => user.errors.push(e));
      socket.on("club", (s) => {
        if (s.revision > user.revision) Object.assign(user, s);
      });
      if (name) await login(main, name);
      await until("fresh chess snapshot", () => user.revision !== -1);
      return user;
    };
    const act = (u, kind, table, extra = {}) => u.socket.emit("act", { kind, table, ...extra });
    const sit = (u, table, name) => act(u, "sit", table, { name });
    const move = (u, table, ply, uci) => act(u, "move", table, { ply, uci });
    try {
      const [a, b, c, d, watch] = await Promise.all(["Ada", "Lin", "Jan", "Mika", null].map(join));
      sit(watch, 0, "fake");
      await until("guests cannot sit", () => watch.errors[0] === "auth");
      watch.errors = [];
      act(a, "sit", 0, { name: "Лиза", slot: 2 });
      await until("white seat", () => watch.tables.length === 1);
      const id = watch.tables[0].id;
      assert.equal(watch.tables[0].slot, 2);
      act(b, "sit", 0, { slot: 2 });
      await until("same physical table was claimed", () => b.errors[0] === "occupied");
      b.errors = [];
      assert.equal(watch.tables[0].white.name, "Ada");
      assert(!("account" in watch.tables[0].white));
      const duplicate = await join("Ada");
      sit(duplicate, id, "Lin");
      await until("self-play rejected", () => duplicate.errors[0] === "duplicate");
      sit(b, id, "Ваня");
      act(c, "sit", 0, { blitz: "3+2" });
      await until("second table", () => watch.tables.length === 2 && watch.tables[0].black);
      assert.deepEqual(watch.tables.map(t => t.slot), [2,0]);
      const other = watch.tables[1].id;
      assert.deepEqual(watch.tables[1].clock, { mode: "3+2", ms: [180000, 180000] });
      sit(d, other, "Катя");
      await until("must accept the advertised clock", () => d.errors[0] === "blitz");
      d.errors = [];
      act(d, "sit", other, { blitz: "3+2" });
      await until("two live games", () => watch.tables[1].black);
      // A third party cannot subscribe to a call by supplying a table number.
      for (const user of clients) {
        user.signals = [];
        user.socket.on("voice", (signal) => user.signals.push(signal));
        user.socket.on("voice-error", (table) => (user.refused = table));
      }
      const voice = (user, kind, extra = {}) => user.socket.emit("voice", { table: id, kind, ...extra });
      voice(c, "join");
      await until("other table refused", () => c.refused === id);
      voice(a, "join");
      await until("invitation", () => b.signals.length === 1);
      const offer = { epoch: 0, sdp: "v=0\r\nm=audio 9 RTP/AVP 0\r\n" };
      voice(a, "offer", offer);
      await until("one-sided call refused", () => a.refused === id);
      voice(b, "join");
      await until("mutual consent", () => a.signals[1]?.joined.every(Boolean));
      voice(a, "offer", offer);
      await until("private offer", () => b.signals[2]?.kind === "offer");
      voice(b, "leave");
      await until("both disconnected", () => a.signals.at(-1)?.epoch === 1);
      assert.deepEqual([watch.signals, c.signals, d.signals], [[], [], []]);
      assert.ok(!("voice" in watch.tables[0]));
      move(watch, id, 0, "e2e4");
      move(b, id, 0, "e2e4");
      move(a, id, 0, "e2e5");
      await until("illegal requests", () => a.errors.length && b.errors.length && watch.errors.length);
      assert.deepEqual([watch.errors[0], b.errors[0], a.errors[0]], ["auth", "turn", "illegal"]);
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
      const game = watch.tables[0].game;
      assert.equal(watch.tables[0].delta, -12);
      assert.equal(watch.tables[1].ply, 1);
      c.socket.close();
      await until("disconnect forfeit", () => watch.tables[1].result === "whiteLeft");
      act(d, "leave", other);
      act(a, "leave", id);
      act(b, "leave", id);
      await until("no ghost seats", () => !watch.tables.length);
      const museum = (u, kind, args = {}) => u.socket.emit("museum", { kind, ...args });
      museum(watch, "list", { before: 0, mine: false });
      await until("public results", () => watch.archive);
      assert.equal(watch.archive.leaders[0].name, "Lin");
      assert.equal(watch.archive.leaders[0].rating, 1212);
      assert.equal(watch.archive.leaders.length, 2);
      assert.equal(watch.archive.games.length, 2);
      museum(a, "list", { before: 0, mine: true });
      await until("my games", () => a.archive?.games.length === 1);
      museum(watch, "create", { game, ply: 0 });
      await until("created", () => watch.screen);
      const { code } = watch.screen;
      museum(b, "join", { code });
      await until("audience", () => b.screen?.members.length === 2);
      museum(b, "seek", { code, ply: 3, playing: false });
      await until("viewer cannot steer", () => b.reason === "host");
      museum(watch, "seek", { code, ply: 2, playing: true });
      await until("both see next position", () => b.screen.ply >= 3 && watch.screen.ply >= 3);
      watch.socket.disconnect();
      await until("new host", () => b.screen.members[0] === b.socket.id);
      museum(b, "seek", { code, ply: 1, playing: false });
      await until("new host controls", () => b.screen.ply === 1);
      clients.forEach((u) => {
        u.socket.disconnect();
        u.main.disconnect();
      });
      await restart();
      const last = await join();
      museum(last, "record", { game });
      await until("archive survives restart", () => last.record);
      assert.equal(last.record.moves, "f2f3 e7e5 g2g4 d8h4");
      museum(last, "list", { mine: false, before: 0 });
      await until("scores survive restart", () => last.archive);
      assert.equal(last.archive.leaders[1].rating, 1188);
    } finally {
      clients.forEach((u) => {
        u.socket.disconnect();
        u.main.disconnect();
      });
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
console.log(
  "Chess club passed. Accounts, two games, archive, Elo, synchronized replay, host migration and restart.",
);
