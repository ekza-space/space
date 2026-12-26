import { test } from "node:test";
import assert from "node:assert/strict";
import { Academy } from "../../src/features/academy/session";
import { match } from "../../src/features/academy/chess/match";
import { study } from "../../src/features/academy/chess/study";
import { localWorlds } from "../../src/features/academy/offline/progress";

test("two local players can finish a game without changing the open tactic", () => {
  const session = new Academy(),
    chess = study(session),
    play = match(session);
  chess.choose(2);
  const tactic = chess.position;
  play.enter();
  assert.equal(play.snapshot().view, "study");
  play.local();
  play.pick("d7");
  play.pick("d5");
  assert.equal(play.snapshot().ply, 0);
  play.flip();
  assert.ok(play.snapshot().flipped);
  for (const field of ["f2", "f3", "e7", "e5", "g2", "g4", "d8", "h4"] as const) play.pick(field);
  assert.equal(play.snapshot().result, "Мат · победили чёрные");
  assert.equal(play.position.check, "e1");
  assert.equal(play.playable, false);
  play.local();
  assert.equal(play.snapshot().ply, 0);
  assert.equal(play.snapshot().result, "");
  play.close();
  assert.equal(chess.position, tactic);
});
test("local progress restores the lesson, bar and solved tactics from a fresh session", () => {
  let raw = "";
  const storage = {
    getItem: () => raw,
    setItem: (_: string, s: string) => {
      raw = s;
    },
  };
  const s = localWorlds(storage);
  s.select(2);
  s.answer(8);
  s.piano!.choose(14, "left");
  s.piano!.jump(3);
  s.piano!.tempo(0.6);
  const chess = s.chess!;
  chess.choose(1);
  for (let i = 0; i < 2; i++) {
    const m = chess.next!;
    chess.pick(m.from);
    chess.pick(m.to);
    if (!i) chess.advance();
  }
  const fresh = localWorlds(storage);
  assert.equal(fresh.snapshot().lesson, 2);
  assert.deepEqual(fresh.snapshot().passed, [2]);
  assert.equal(fresh.piano!.snapshot().piece, 14);
  assert.equal(fresh.piano!.bar, 3);
  assert.equal(fresh.piano!.snapshot().hand, "left");
  assert.equal(fresh.piano!.snapshot().tempo, 0.6);
  assert.equal(fresh.chess!.snapshot().mode, "solved");
  assert.deepEqual(fresh.chess!.snapshot().passed, [1]);
  raw = "{broken";
  assert.equal(localWorlds(storage).snapshot().lesson, 0);
  const denied = localWorlds({
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  });
  assert.doesNotThrow(() => denied.select(1));
});
