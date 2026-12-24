import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { io } from "socket.io-client";
import { until, withRoomServer } from "./testing/room-server.mjs";

await withRoomServer(async ({ url, restart }) => {
  const all = [];
  async function connect(key = randomBytes(16).toString("hex"), id = 1) {
    const s = io(url, {
      forceNew: true,
      transports: ["websocket"],
      extraHeaders: { Origin: url },
      autoConnect: false,
      reconnection: false,
    });
    const notices = [];
    all.push(s);
    let joined = false;
    s.on("presence ready", (data) => {
      joined = data.roomId === "1/planet/" + id;
    });
    s.on("planet changed", (value) => notices.push(value));
    s.on("connect", () => s.emit("join-space", "1/planet/" + id));
    s.connect();
    await until("planet claim", () => joined);
    const send = async (action) => {
      const reply = await s.timeout(3000).emitWithAck("planet request", { key, action });
      assert.ok(!JSON.stringify(reply).includes(key));
      return reply;
    };
    return { s, key, notices, send };
  }
  try {
    const a = await connect(),
      b = await connect(),
      c = await connect(undefined, 2);
    const rent = { op: "rent", id: 1 },
      open = { op: "open", id: 1 };
    const claims = await Promise.all([a.send(rent), b.send(rent)]);
    assert.deepEqual(claims.map((x) => x.error || "rented").sort(), ["rented", "taken"]);
    const [owner, visitor] = claims[0].error ? [b, a] : [a, b];
    const info = await owner.send({ op: "list" });
    assert.equal(info.rooms.length, 12);
    assert.equal(info.rooms.filter((r) => r.mine).length, 1);
    assert.equal((await owner.send({ op: "rent", id: 2 })).error, "one_room");
    const payload = {
      op: "paint",
      id: 1,
      revision: 1,
      strokes: [
        {
          color: 3,
          width: 10,
          points: [
            [13, 14],
            [200, 250],
          ],
        },
      ],
    };
    assert.equal((await visitor.send(payload)).error, "not_renter");
    assert.equal((await c.send(payload)).error, "wrong_room");
    assert.equal((await owner.send(payload)).room.revision, 2);
    await until("live room notification", () => visitor.notices.length === 2);
    assert.deepEqual(c.notices, []);
    const wall = await visitor.send(open);
    assert.deepEqual(wall.strokes, payload.strokes);
    assert.equal(wall.room.mine, false);
    assert.ok(!JSON.stringify(wall).includes(owner.key));
    assert.equal((await owner.send(payload)).error, "conflict");
    console.log("PASS rental race, isolation, private editing, wall broadcast and stale tab");
    const table = { prop: "sunday-table", x: 0, z: -4, turn: 2 };
    const layout = { op: "furnish", id: 1, revision: 2, layout: [table] };
    assert.equal((await visitor.send(layout)).error, "not_renter");
    assert.equal((await c.send(layout)).error, "invalid_layout");
    const bogus = await connect(owner.key);
    for (const invalid of [
      [{ ...table, prop: "not-a-prop" }],
      [{ ...table, x: 33 }],
      [{ ...table, z: 8 }],
      [{ ...table, turn: 8 }],
      Array(19).fill(table),
    ]) {
      assert.equal((await bogus.send({ ...layout, layout: invalid })).error, "invalid_layout");
    }
    assert.equal(
      (await bogus.send({ ...layout, layout: [{ ...table, paid: true }] })).error,
      "invalid_request",
    );
    const placed = await owner.send(layout);
    assert.deepEqual(placed.strokes, payload.strokes);
    assert.deepEqual((await visitor.send(open)).layout, [table]);
    assert.equal((await owner.send(layout)).error, "conflict");
    assert.deepEqual((await owner.send({ ...payload, revision: 3 })).layout, [table]);
    all.forEach((s) => s.disconnect());
    await restart();
    const resumed = await connect(owner.key);
    const again = await resumed.send(open);
    assert.equal(again.room.mine, true);
    assert.deepEqual(again.strokes, payload.strokes);
    assert.equal(again.room.until, wall.room.until);
    assert.deepEqual(again.layout, [table]);
    const cleared = await resumed.send({ op: "release", id: 1, revision: 4 });
    assert.deepEqual(cleared.layout, []);
    assert.deepEqual(cleared.strokes, []);
    const next = await connect();
    assert.equal((await next.send(rent)).room.mine, true);
    assert.equal((await resumed.send(payload)).error, "not_renter");
    console.log("PASS restart, browser recovery, release and re-rental");
  } finally {
    all.forEach((s) => s.disconnect());
  }
});
