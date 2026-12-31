// Local end-to-end check with the sibling Rust binary, no GPU or persistent data.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";
import { until, withRoomServer } from "../testing/room-server.mjs";
import { HallGuide, listenForRoom } from "./guide.mjs";
import { createGuideBrain } from "./guide-brain.mjs";

const guide = new HallGuide({ filename: ":memory:", brain: createGuideBrain() });
const listener = await listenForRoom(guide);
const guests = [];

async function exercise({ url, origin }) {
  async function guest(roomId) {
    const socket = io(url, {
      forceNew: true,
      transports: ["websocket"],
      extraHeaders: { Origin: origin },
      reconnection: false,
    });
    guests.push(socket);
    const messages = [],
      failures = [];
    let joined = false;
    socket.on("chat message", (m) => messages.push(m));
    socket.on("guide unavailable", (e) => failures.push(e));
    socket.on("presence ready", (event) => {
      joined = event.roomId === roomId;
    });
    socket.emit("join-space", { roomId, claimId: 1, presenceToken: randomUUID() });
    await until("guest joins " + roomId, () => joined);
    return {
      messages,
      failures,
      send: (data) => socket.timeout(3000).emitWithAck("chat message", { roomId, ...data }),
    };
  }
  const asker = await guest("1");
  const peer = await guest("1");
  const outside = await guest("2");
  const { ticket } = guide.handle("player", "/guide/ticket", { visit: randomUUID() });
  const question = { message: "@Котик Где найти грибы?", guide: { ticket, lang: "ru" } };
  assert.ok((await outside.send(question)).ok);
  assert.ok(
    (await peer.send({ message: "Hello", nickname: "Orbit Kitten", id: "ekza:kitten", action: "map" })).ok
  );
  await until("ordinary chat delivered", () => asker.messages.length === 1);
  assert.notEqual(asker.messages[0].id, "ekza:kitten");
  assert.equal(asker.messages[0].action, undefined);
  const ack = await asker.send(question);
  assert.ok(ack.ok);
  await until("one guide answer in both clients", () => [asker, peer].every((g) => g.messages.length === 3));
  assert.deepEqual(asker.messages, peer.messages);
  assert.equal(asker.messages[1].messageId, ack.messageId);
  assert.equal(asker.messages[2].replyTo, ack.messageId);
  assert.equal(asker.messages[2].id, "ekza:kitten");
  assert.equal(asker.messages[2].action, "forest");
  assert.ok(!JSON.stringify(asker.messages).includes(ticket));
  assert.ok((await asker.send(question)).ok);
  await until("ticket replay rejected", () => asker.failures.length === 1);
  assert.equal(peer.failures.length, 0);
  assert.equal(outside.messages.length, 1);
  const { turns } = guide.handle("player", "/guide/history", {});
  assert.equal(turns.length, 1);
  assert.equal(turns[0].question, question.message);
  assert.equal(turns[0].answer, peer.messages[2].message);
  console.log("Portal Hall · two guests, one public reply, isolated room, single saved turn.");
}

try {
  await withRoomServer(
    async (room) => {
      try {
        await exercise(room);
      } finally {
        for (const guest of guests) guest.disconnect();
      }
    },
    { guide: listener }
  );
} finally {
  await listener.close();
  guide.close();
}
