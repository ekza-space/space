import test from "node:test";
import { EventEmitter } from "node:events";
import type { Socket } from "socket.io-client";
import assert from "node:assert/strict";
import { Academy, academyRoom } from "../../src/features/academy/session";
import { controlling, duel, type Duel } from "../../src/features/academy/duel/session";
import {
  arena,
  catcher,
  fire,
  incoming,
  intercept,
  puzzle,
  startDial,
} from "../../src/features/academy/duel/rules";

test("Tower Duel is local to Space 1", () => {
  assert.equal(academyRoom("1", "#duel"), "duel");
  assert.equal(academyRoom("4", "#duel"), null);
  assert.equal(academyRoom("1", "#duels"), null);
});
test("All puzzle variants have a playable intersection and two consistent radar readings", () => {
  const answers = new Set<number>();
  for (let seed = 0; seed < 240; seed++)
    for (let turn = 0; turn < 6; turn++)
      for (const route of [0, 1]) {
        const q = puzzle({ seed, turn }, route);
        assert.equal(q.h(0), q.c);
        assert.equal(q.h(1) - q.h(0) + q.k, q.b);
        assert.equal(q.h(q.duration), q.end);
        assert.notEqual(startDial(q), q.b);
        assert.ok(q.b >= q.k * q.duration - 2 && q.b <= q.k * q.duration + 3);
        assert.ok(q.future.length > 0);
        for (const t of q.future) {
          const z = q.z(t);
          assert.ok(Number.isInteger(t) && Number.isInteger(z) && Math.abs(z) <= 5);
          assert.equal(q.h(t), q.gate);
          assert.ok(q.valid({ t, z }));
          assert.equal(z !== 0, q.level === 3);
          if (q.level === 3) answers.add(t);
          const side = turn % 2;
          const shot = incoming(q, side, t);
          const block = catcher(q, side, { t, z }, t);
          assert.ok(shot.every((v, i) => Math.abs(v - block[i]) < 1e-8));
        }
        for (let t = 2; t < q.duration; t++)
          for (let z = -5; z <= 5; z++) {
            assert.equal(q.valid({ t, z }), q.h(t) === q.gate && q.z(t) === z);
          }
        assert.ok(!q.valid({ t: 1, z: q.z(1) }));
      }
  assert.deepEqual([...answers].sort(), [2, 4, 5]);
});
test("A side-view near miss is a point to the attacker, a bad launch to the defender", () => {
  const g = arena(3, 0);
  const q = puzzle(g, 0);
  const miss = fire(g, { route: 0, b: q.b + 1 });
  assert.deepEqual(miss.score, [0, 1]);
  assert.equal(intercept(miss, { t: 2, z: -4 }), miss);
  const shot = fire(g, { route: 0, b: q.b });
  assert.deepEqual(intercept(shot, { t: 2, z: 0 }).score, [1, 0]);
  assert.deepEqual(intercept(shot, { t: 2, z: -4 }).score, [0, 1]);
  assert.equal(intercept(g, { t: 2, z: -4 }), g);
});
function advance(game: Duel, phase: string) {
  for (let f = 0; f < 250 && game.snapshot().phase !== phase; f++) game.advance(0.05);
  assert.equal(game.snapshot().phase, phase);
}
test("Pass and play switches roles at each level, replay awards no extra points", () => {
  const game = duel(new Academy());
  game.local("pair");
  for (let turn = 0; turn < 6; turn++) {
    const route = turn % 2;
    const q = puzzle(game.snapshot().game, route);
    assert.equal(controlling(game.snapshot()), route);
    game.select(route);
    game.adjust("b", q.b);
    game.launch();
    advance(game, "defense");
    assert.equal(controlling(game.snapshot()), 1 - route);
    const t = q.future[q.future.length - 1];
    game.adjust("t", t);
    game.adjust("z", q.z(t));
    game.launch();
    advance(game, "result");
    game.replay();
    advance(game, "result");
    assert.equal(game.snapshot().game.winner, 1 - route);
    game.ready();
  }
  assert.deepEqual(game.snapshot().game.score, [3, 3]);
  assert.equal(game.snapshot().phase, "result");
});
test("A pilot can defend first against a bot and pause indefinitely before answering", () => {
  const game = duel(new Academy());
  game.level(3);
  game.local("bot", 1);
  advance(game, "defense");
  for (let i = 0; i < 500; i++) game.advance(0.1);
  const { game: g, phase, route } = game.snapshot();
  assert.equal(phase, "defense");
  const q = puzzle(g, route);
  const t = q.future[0];
  game.adjust("t", t);
  game.adjust("z", q.z(t));
  game.launch();
  advance(game, "result");
  assert.deepEqual(game.snapshot().game.score, [0, 1]);
  game.home();
  assert.equal(game.snapshot().page, "home");
});

function inviteFixture() {
  const session = new Academy();
  session.nickname = "Player";
  session.partyKey = "ab".repeat(16);
  const socket = Object.assign(new EventEmitter(), {
    connected: true,
    id: "guest",
    connect() { socket.emit("connect"); },
    disconnect() { this.connected = false; },
  });
  const commands: object[] = [];
  socket.on("act", command => commands.push(command));
  session.connectDuel = () => socket as unknown as Socket;
  const game = duel(session);
  game.network();
  return { game, socket, commands, session };
}

test("A private duel joins once by key and never falls back to public games", () => {
  const { game, socket, commands, session } = inviteFixture();
  assert.deepEqual(commands, [{ kind: "party", name: "Player", key: session.partyKey }]);
  const publicGame = { ...arena(1, 0), id: 1, pilots: [{ id: "stranger", name: "Stranger" }] };
  socket.emit("arenas", { rev: 1, games: [publicGame] });
  assert.equal(game.snapshot().page, "lobby");
  assert.deepEqual(game.snapshot().games, []);
  const own = { ...arena(1, 1), id: 2, pilots: [{ id: "host", name: "Host" }, { id: socket.id, name: "Player" }] };
  socket.emit("arenas", { rev: 2, games: [publicGame, own] });
  assert.equal(game.snapshot().page, "battle");
  assert.equal(game.snapshot().me, 1);
  socket.emit("arenas", { rev: 3, games: [publicGame] });
  assert.equal(game.snapshot().page, "lobby");
  assert.ok(game.snapshot().error);
  assert.equal(socket.connected, false);
  assert.deepEqual(game.snapshot().games, []);
  game.home();
});

test("An interrupted private seat never resends its invitation on reconnect", () => {
  const { game, socket } = inviteFixture();
  socket.emit("disconnect");
  assert.ok(game.snapshot().error);
  assert.equal(socket.listenerCount("connect"), 0);
  assert.equal(socket.connected, false);
  game.home();
});
