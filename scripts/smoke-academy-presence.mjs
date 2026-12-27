// Run against the sibling debug server with an isolated data directory.
// Reuse the site's real room client so this exercises claims and roster deltas.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";
import { loadClient, until } from "./testing/room-server.mjs";

import { withAccounts } from "./testing/chess-accounts.mjs";

await withAccounts(async ({ dir, url, origin, login }) => {
  const { events, bindRoomPresence } = await loadClient(dir);
  const visitors = [];
  function visitor(nickname, model) {
    const token = randomUUID();
    const avatar = "/avatars/defaults/" + model + ".glb";
    const socket = io(url, {
      forceNew: true,
      autoConnect: false,
      reconnection: false,
      extraHeaders: { Origin: origin },
    });
    let binding,
      claim = 0;
    const user = {
      socket,
      avatar,
      peers: {},
      club: undefined,
      tables: [],
      update(path) {
        socket.emit(events.setUserData, { nickname, avatar: path, presenceToken: token });
      },
      async enter(roomId) {
        binding?.dispose();
        binding = bindRoomPresence({
          socket,
          roomId,
          presenceToken: token,
          nextClaim: () => ++claim,
          status: (s) => (user.status = s),
          clients: (c) => (user.peers = c),
          error: (e) => (user.error = e),
        });
        await until(nickname + " in " + roomId, () => user.status === "online");
        assert.equal(user.error, null);
      },
      async play(throughExistingTable = false) {
        await login(socket, nickname);
        const club = (user.club = socket.io.socket("/chess"));
        club.on("club", (s) => (user.tables = s.tables));
        club.connect();
        await until("shared connection", () => club.connected && (!throughExistingTable || user.tables[0]?.white));
        assert.equal(club.id, socket.id);
        if (throughExistingTable) assert.ok(user.peers[user.tables[0].white.id]);
        club.emit("act", {
          kind: "sit",
          table: throughExistingTable ? user.tables[0].id : 0,
          name: nickname,
        });
      },
      close() {
        user.club?.disconnect();
        binding?.dispose();
        socket.disconnect();
      },
    };
    socket.on("connect", () => user.update(avatar));
    visitors.push(user);
    socket.connect();
    return user;
  }
  const a = visitor("Ada", "witch"),
    b = visitor("Lin", "astronaut");
  const together = () =>
    until(
      "both appearances",
      () => a.peers[b.socket.id]?.avatar === b.avatar && b.peers[a.socket.id]?.avatar === a.avatar,
    );
  try {
    await Promise.all(visitors.map((v) => v.enter("1")));
    await together();
    for (const hall of ["math", "piano", "museum", "chess"]) {
      const room = "1/academy/" + hall;
      await a.enter(room);
      await until("departed from previous hall", () => !b.peers[a.socket.id]);
      assert.equal(a.peers[b.socket.id], undefined);
      const board = { module: 12, x10: 15, volume: true, quiz: false };
      if (hall === "math") a.socket.emit(events.mathStudy, { study: board });
      const stage = { title: "Practice", hand: "both", demo: false };
      if (hall === "piano") a.socket.emit(events.pianoStage, { stage, seq: 1 });
      await b.enter(room);
      await together();
      if (hall === "math") {
        await until("board on arrival", () => b.peers[a.socket.id]?.study);
        assert.deepEqual(b.peers[a.socket.id].study, board);
        a.socket.emit(events.mathStudy, { study: null });
        await until("board hidden", () => !b.peers[a.socket.id]?.study);
        assert.equal(b.peers[a.socket.id].avatar, a.avatar);
        a.socket.emit(events.mathStudy, { study: { ...board, quiz: true } });
        await until("independent quiz snapshot", () => b.peers[a.socket.id]?.study?.quiz);
      } else {
        assert.equal(b.peers[a.socket.id].study, undefined);
      }
      if (hall === "piano") {
        await until("programme on arrival", () => b.peers[a.socket.id]?.piano);
        assert.deepEqual(b.peers[a.socket.id].piano, stage);
        const heard = [],
          outside = visitor("Outside", "astronaut");
        const frames = [];
        outside.socket.on(events.pianoKeys, (key) => frames.push(key));
        b.socket.on(events.pianoKeys, (key) => heard.push(key));
        await outside.enter("1");
        const watch = { seq: 1, ids: [a.socket.id] };
        outside.socket.emit(events.pianoWatch, watch);
        b.socket.emit(events.pianoWatch, watch);
        const pause = () => new Promise((resolve) => setTimeout(resolve, 80));
        await pause();
        const keys = [[60, -90, 1]];
        a.socket.emit(events.pianoKeys, { id: b.socket.id, keys, seq: 3 });
        a.socket.emit(events.pianoKeys, { keys, seq: 2 });
        await until("live keys", () => heard.length);
        assert.deepEqual(heard, [{ id: a.socket.id, seq: 2, keys }]);
        await b.enter("1");
        a.socket.emit(events.pianoKeys, { keys, seq: 4 });
        await pause();
        assert.equal(heard.length, 1);
        assert.deepEqual(frames, []);
        await b.enter(room);
        await together();
        b.socket.emit(events.pianoWatch, { ...watch, seq: 2 });
        a.socket.emit(events.pianoStage, { stage: null, seq: 5 });
        await until("private practice", () => !b.peers[a.socket.id]?.piano);
        a.socket.emit(events.pianoKeys, { keys, seq: 6 });
        await pause();
        assert.equal(heard.length, 1);
        a.socket.emit(events.pianoStage, { stage, seq: 7 });
        await until("reopen piano", () => b.peers[a.socket.id]?.piano);
      } else assert.equal(b.peers[a.socket.id].piano, undefined);
    }
    await a.play();
    await until("first seat", () => a.tables[0]?.white?.id === a.socket.id);
    // Join the existing table after receiving its initial snapshot.
    await b.play(true);
    assert.equal(b.peers[b.tables[0].white.id].avatar, a.avatar);
    await until("other player seated", () => a.tables[0]?.black?.id === b.socket.id);
    const black = a.tables[0].black.id;
    assert.equal(a.peers[black].avatar, b.avatar);
    b.update("/avatars/defaults/kate.glb");
    await until("change while seated", () => a.peers[black]?.avatar === "/avatars/defaults/kate.glb");
    b.club.disconnect();
    await b.enter("1");
    await until("vacated", () => !a.peers[black]);
    assert.ok(b.socket.connected);
    console.log("Portal Hall, independent Academy rosters, shared chess identities and skin changes passed");
  } finally {
    visitors.forEach((v) => v.close());
  }
});
