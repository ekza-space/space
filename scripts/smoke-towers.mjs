// Confirm that a real server agrees with the browser's puzzle rules.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { io } from "socket.io-client";
import { withRoomServer, until } from "./testing/room-server.mjs";
const path = new URL("../src/features/academy/duel/rules.ts", import.meta.url);
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(path)],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const { puzzle } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
await withRoomServer(
  async ({ url, origin }) => {
    const clients = [];
    const connect = () => {
      const socket = io(url + "/towers", {
        forceNew: true,
        reconnection: false,
        extraHeaders: { Origin: origin },
      });
      const u = {
        socket,
        rev: -1,
        games: [],
        errors: [],
        act: (kind, fields) => socket.emit("act", { kind, ...fields }),
      };
      clients.push(u);
      socket.on("reject", (reason) => u.errors.push(reason));
      socket.on("arenas", (s) => {
        if (s.rev > u.rev) Object.assign(u, s);
      });
      return u;
    };
    try {
      const [a, b] = [connect(), connect()];
      await until("two pilots", () => clients.every((p) => p.rev >= 0));
      a.act("create", { name: "Ася", level: 1 });
      await until("arena appears", () => b.games.length === 1);
      const id = b.games[0].id;
      b.act("join", { name: "Егор", id });
      await until("arena fills", () => clients.every((p) => p.games[0]?.pilots.length === 2));
      const score = [0, 0];
      for (let turn = 0; turn < 6; turn++) {
        const side = turn % 2,
          route = (turn + 1) % 2;
        const q = puzzle(a.games[0], route);
        const shot = { id, turn, b: q.b, route };
        if (!turn) {
          b.act("shoot", shot);
          await until("out of turn", () => b.errors.length > 0);
          assert.equal(b.errors.pop(), "turn");
        }
        clients[side].act("shoot", shot);
        await until("launch", () => clients.every((p) => p.games[0].shot?.b === q.b));
        const t = q.future[0];
        const z = turn === 5 ? 0 : q.z(t);
        clients[1 - side].act("block", { id, turn, t, z });
        const winner = turn === 5 ? side : 1 - side;
        score[winner]++;
        await until("result", () => clients.every((p) => p.games[0].winner === winner));
        for (const p of clients) {
          assert.deepEqual(p.games[0].score, score);
          if (turn < 5) p.act("next", { id, turn });
        }
        if (turn < 5) await until("role swap", () => clients.every((p) => p.games[0].turn === turn + 1));
      }
      assert.deepEqual(score, [2, 4]);
      assert.deepEqual(
        clients.flatMap((p) => p.errors),
        [],
      );
      a.socket.disconnect();
      await until("closed game", () => b.games.length === 0);
    } finally {
      for (const p of clients) p.socket.disconnect();
    }
  },
  { solo: true },
);
console.log("Tower Duel passed. Six rounds on the Rust server, swapped roles, 3D miss and disconnect.");
