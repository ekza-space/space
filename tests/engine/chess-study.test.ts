import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { moments } from "../../src/features/academy/chess/stories";
import { Study, study } from "../../src/features/academy/chess/study";
import { Academy } from "../../src/features/academy/session";

test("the five Chess Pocket positions have legal moves, mates and accurate attack paths", () => {
  const s = new Study();
  assert.deepEqual(
    moments.map((m) => m.game.id),
    [47538, 25263, 63921, 37523, 12716],
  );
  for (const [i, entry] of moments.entries()) {
    s.choose(i);
    assert.equal(s.snapshot().mode, "puzzle");
    const a = s.next!;
    assert.equal(s.snapshot().flipped, a.color === "b");
    s.pick(a.from);
    s.pick(a.to);
    assert.equal(s.snapshot().mode, "reply");
    const reply = s.next!;
    s.pick(reply.from);
    s.pick(reply.to);
    assert.equal(s.snapshot().selected, undefined);
    assert.equal(s.next, reply);
    s.advance();
    assert.equal(s.position.move, reply);
    assert.equal(s.snapshot().mode, "puzzle");
    const b = s.next!;
    s.pick(b.from);
    s.pick(b.to);
    assert.equal(s.snapshot().mode, "solved");
    const final = new Chess(s.position.fen);
    assert.ok(final.isCheckmate());
    for (const [from, to] of entry.lines)
      assert.ok(final.attackers(to, b.color).includes(from), entry.meet + " " + from + "→" + to);
    assert.equal(s.snapshot().passed.length, i + 1);
  }
  s.another();
  assert.equal(s.game.id, 47538);
});

test("illegal moves and other legal choices keep the position intact, hints work with either selection order", () => {
  const s = new Study(),
    before = s.position;
  s.pick("e8");
  assert.match(s.instruction, /фигуру белых/);
  s.pick("b3");
  s.pick("b2");
  assert.match(s.instruction, /нельзя/);
  s.pick("b4");
  assert.match(s.instruction, /допустимый ход/);
  assert.equal(s.position, before);
  s.clue();
  s.clue();
  assert.match(s.instruction, /Qb8/);
  s.pick("b3");
  s.pick("b8");
  s.advance();
  s.clue();
  s.clue();
  s.pick("d8");
  assert.equal(s.snapshot().mode, "solved");
  assert.deepEqual(s.snapshot().passed, [0]);
});

test("replay includes the start, castling, pauses, blindfold, single-move guessing and exact final board", () => {
  const session = new Academy();
  const s = study(session);
  s.seek(-1);
  assert.equal(s.snapshot().ply, 0);
  s.see();
  s.autoplay();
  s.advance();
  assert.equal(s.snapshot().blind, true);
  s.pause();
  s.advance();
  assert.equal(s.snapshot().ply, 1);
  s.guess();
  assert.equal(s.snapshot().blind, false);
  s.pick("e7");
  s.pick("e5");
  assert.equal(s.snapshot().mode, "found");
  assert.equal(s.snapshot().ply, 2);
  assert.deepEqual(s.snapshot().passed, []);
  s.seek(23);
  const castle = new Chess(s.position.fen);
  assert.equal(castle.get("c1")?.type, "k");
  assert.equal(castle.get("d1")?.type, "r");
  s.autoplay();
  while (s.snapshot().playing) s.advance();
  assert.equal(s.snapshot().ply, s.end);
  assert.ok(new Chess(s.position.fen).isCheckmate());
  assert.equal(study(session), s);
  s.seek(99999);
  s.guess();
  assert.equal(s.snapshot().mode, "replay");
});

test("archive challenges handle promotion alternatives, en passant and invalid records", () => {
  const s = new Study();
  const game = { ...s.game, moves: "a4 h5 a5 h4 a6 h3 axb7 hxg2 bxa8=N" };
  s.open(game);
  s.seek(8);
  s.guess();
  s.pick("b7");
  s.pick("a8");
  assert.equal(s.snapshot().promotion, "a8");
  s.pick("a8", "q");
  assert.equal(s.snapshot().ply, 8);
  s.pick("a8", "n");
  assert.equal(s.snapshot().mode, "found");
  assert.equal(new Chess(s.position.fen).get("a8")?.type, "n");
  assert.throws(() => s.open({ ...game, moves: "e5" }));
  assert.equal(s.game, game);
  s.open({ ...game, moves: "e4 a6 e5 d5 exd6" });
  s.seek(4);
  s.guess();
  s.pick("e5");
  s.pick("d6");
  assert.equal(s.snapshot().mode, "found");
  assert.equal(new Chess(s.position.fen).get("d5"), undefined);
});
