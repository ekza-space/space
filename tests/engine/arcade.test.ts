import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gates } from "../../src/features/portal-hall/navigation";
import { gamesByGate } from "../../src/features/portal-hall/games";
import { invitation } from "../../src/features/portal-hall/servers";
import { catalog, ids, parseGame, gameLink } from "../../src/features/arcade/catalog";
import type { Input, Round, Direction } from "../../src/features/arcade/contract";
import { ArcadeSession } from "../../src/features/arcade/session";
import { create as echo } from "../../src/features/arcade/games/lanterns";

const keys: Record<string, Direction> = { u: "up", d: "down", r: "right", l: "left" };
function steps(round: Round, sequence: string, time = 0) {
  for (const s of sequence) round.input(keys[s], (time += 0.17));
  return round.status(time);
}
test("games only depend on the shared pure contract and grid", () => {
  const root = "src/features/arcade/games";
  const modules = readdirSync(root).filter((n) => n.endsWith(".ts"));
  assert.deepEqual(modules.sort(), ids.map((id) => id + ".ts").sort());
  for (const file of modules) {
    const src = readFileSync(root + "/" + file, "utf8");
    for (const [, path] of src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g))
      assert.ok(["../contract", "../grid"].includes(path), file + " depends on " + path);
  }
});

test("nine games have isolated factories and exact Space 1 routes", async () => {
  assert.equal(ids.length, 9);
  for (const id of ids) {
    assert.equal(parseGame(gameLink(id), "1"), id);
    assert.equal(parseGame(gameLink(id), "2"), undefined);
    const { create } = await catalog[id].load();
    const a = create(),
      b = create();
    const before = b.status(0);
    assert.notEqual(a, b);
    assert.equal(a.scene().tiles.length, a.width * a.depth);
    a.input("up", 0);
    a.tick?.(1);
    assert.deepEqual(b.status(0), before);
  }
  for (const bad of ["#game=", "#game=__proto__", "#game=vault?x", "#game=../frost", "#game=constructor"])
    assert.equal(parseGame(bad, "1"), undefined);
});

test("each puzzle and courier route has a complete solution", async () => {
  for (const [game, path] of [
    ["circuit", "uuurrrrdddlllurr"],
    ["vault", "luuudddrruudlluurr"],
    ["frost", "urdurd"],
    ["courier", "rruurrru ul rddllluulldd uurr ddddrrr"],
  ] as const) {
    const round = (await catalog[game].load()).create();
    const status = steps(round, path.replace(/ /g, ""));
    assert.equal(status.outcome, "won", game + " " + status.counter);
  }
  const garden = (await catalog.bloom.load()).create();
  for (const i of [0, 4, 5, 7]) garden.input({ x: i % 3, z: Math.floor(i / 3) }, 0);
  assert.equal(garden.status(0).outcome, "won");
});

test("undo restores both the player and the movable stones, timeouts end deliveries", async () => {
  const round = (await catalog.vault.load()).create();
  const old = round.scene();
  steps(round, "lu");
  round.input("action", 1);
  round.input("action", 1);
  assert.deepEqual(round.scene(), old);
  const courier = (await catalog.courier.load()).create();
  courier.tick!(45);
  assert.equal(courier.status(45).outcome, "lost");
});

test("echo suppresses input during playback and has three increasingly long phrases", () => {
  const memory = echo(() => 0);
  let time = 0;
  for (let round = 0; round < 3; round++) {
    memory.input("down", time);
    time += 6;
    memory.tick!(time);
    steps(memory, "urdlu".slice(0, 3 + round), time);
    time += 1;
  }
  assert.equal(memory.status(time).outcome, "won");
  const wrong = echo(() => 0);
  wrong.tick!(6);
  wrong.input("left", 6);
  assert.equal(wrong.status(6).outcome, "lost");
});

function advance(r: Round, from: number, to: number, control?: (t: number) => void) {
  for (let i = Math.round(from * 60) + 1; i <= Math.round(to * 60); i++) {
    const t = i / 60;
    control?.(t);
    r.tick?.(t);
    if (r.status(t).outcome) break;
  }
  return r.status(to);
}
test("falling stars can be caught or missed, rails require a timed jump", async () => {
  for (const id of ["starfall", "dash"] as const) {
    const { create } = await catalog[id].load();
    const idle = create();
    assert.equal(advance(idle, 0, 50).outcome, "lost");
    const r = create();
    const end = advance(r, 0, 50, (t) => {
      const token = r.scene().pieces[0];
      if (typeof token.at !== "function") throw Error("expected moving piece");
      const { x, z } = token.at(t);
      if (token.model === "star") r.input({ x, z: 0 }, t);
      else if (token.model === "fence") {
        if (z >= 3.8 && z < 4) r.input("action", t);
      } else r.input({ x: x === 1 ? 0 : 1, z: 5 }, t);
    });
    assert.equal(end.outcome, "won", id);
    assert.equal(end.record, 0);
  }
});

test("crossing crab lanes with timing reaches the flag", async () => {
  const r = (await catalog.tide.load()).create();
  advance(r, 0, 10, (t) => {
    const { player, pieces } = r.scene();
    if (typeof player === "function" || Math.round(t * 60) % 11 !== 0) return;
    if (
      pieces.every(
        (token) =>
          typeof token.at !== "function" ||
          token.at(t).z !== player.z - 1 ||
          Math.abs(token.at(t).x - player.x) > 1,
      )
    )
      r.input("up", t);
  });
  assert.equal(r.status(10).outcome, "won");
});

test("pause, replay and storage are bounded by game, including when storage is unavailable", async () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      setItem: (k: string, v: string) => saved.set(k, v),
      getItem: (k: string) => saved.get(k),
    },
  });
  const s = new ArcadeSession("bloom");
  await s.load();
  s.play();
  s.pause();
  s.advance(1);
  s.input("action");
  assert.equal(s.time, 0);
  s.play();
  s.advance(20);
  assert.equal(s.time, 0.1);
  s.input({ x: 77, z: -2 });
  for (const i of [0, 4, 5, 7]) s.input({ x: i % 3, z: Math.floor(i / 3) });
  assert.equal(s.snapshot().phase, "won");
  assert.equal(s.snapshot().best, 4);
  s.reset(true);
  assert.equal(s.snapshot().status?.record, 0);
  assert.equal(new ArcadeSession("bloom").snapshot().best, 4);
  assert.equal(new ArcadeSession("frost").snapshot().best, undefined);
  assert.equal(saved.size, 1);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw Error("blocked");
    },
  });
  const other = new ArcadeSession("vault");
  await other.load();
  other.play();
  for (const key of "luuudddrruudlluurr") other.input(keys[key] as Input);
  assert.equal(other.snapshot().phase, "won");
  assert.equal(other.snapshot().local, false);
});

test("each portal has exactly one game and shared links select only published game IDs", () => {
  assert.deepEqual(gates.map((g) => gamesByGate[g]).sort(), [...ids].sort());
  const link = (hash: string, room = "1") =>
    invitation("https://space.ekza.io/space/" + room + hash, "https://space.ekza.io");
  for (const hash of ["#games", ...ids.map(gameLink)]) {
    assert.deepEqual(link(hash), { kind: "room", room: "1", hash });
    assert.equal(link(hash, "3"), null);
    assert.equal(link(hash + "?external"), null);
  }
  assert.equal(link("#game=../../module"), null);
});

test("late game imports cannot replace another visit, and records never overwrite a lower score from another tab", async () => {
  const old = new ArcadeSession("dash");
  const pending = old.load();
  old.cancel();
  await pending;
  assert.equal(old.round, undefined);

  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key),
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
  const a = new ArcadeSession("bloom"),
    b = new ArcadeSession("bloom");
  await Promise.all([a.load(), b.load()]);
  for (const session of [a, b]) {
    session.play();
    if (session === b) {
      session.input("action");
      session.input("action");
    }
    for (const i of [0, 4, 5, 7]) session.input({ x: i % 3, z: Math.floor(i / 3) });
    assert.equal(session.snapshot().phase, "won");
    assert.equal(session.snapshot().best, 4);
  }
  assert.equal(store.get("ekza.arcade.v1.bloom"), "4");
});
