import { test } from "node:test";
import assert from "node:assert/strict";
import { Academy, academyRoom } from "../../src/features/academy/session";
import { museum, exhibits, replay } from "../../src/features/academy/chess/museum/museum";
import { study } from "../../src/features/academy/chess/study";

test("museum only opens in Space 1 with a known route or an invite", () => {
  for (const hash of [
    "#museum",
    "#museum=archive",
    "#museum=top",
    "#museum=game-45",
    "#museum=12345678abcdefgh",
  ]) {
    assert.equal(academyRoom("1", hash), "museum");
    assert.equal(academyRoom("2", hash), null);
  }
  for (const hash of ["#museum=game--5", "#museum=game-0", "#museum=abc.html", "#museum=bad"])
    assert.equal(academyRoom("1", hash), null);
});

test("exhibits have a complete game, a key position and a finale independent of puzzles", () => {
  const s = new Academy(),
    m = museum(s);
  const position = study(s).position;
  const lengths = [33, 82, 74, 25, 37];
  assert.equal(exhibits.length, 5);
  exhibits.forEach((ex, i) => {
    m.select(i);
    m.view();
    assert.equal(m.snapshot().game, -ex.game.id);
    assert.equal(m.study.end, lengths[i]);
    assert.ok(m.narration);
    m.seek(m.study.end - 3);
    assert.equal(m.narration, ex.question);
    m.seek(m.study.end);
    assert.equal(m.narration, ex.finish);
    assert.match(m.study.position.move!.san, /#$/);
    m.page("gallery");
  });
  assert.equal(study(s).position, position);
});

test("saved UCI moves reconstruct a complete, validated SAN replay", () => {
  const game = {
    id: 1,
    white: "A",
    black: "B",
    ply: 4,
    result: "blackMate" as const,
    delta: -12,
    time: 1,
    moves: "f2f3 e7e5 g2g4 d8h4",
  };
  assert.equal(replay(game).moves, "f3 e5 g4 Qh4#");
  assert.equal(replay(game).result, "0–1");
  assert.throws(() => replay({ ...game, ply: 3 }));
  assert.throws(() => replay({ ...game, moves: "e2e5" }));
});
