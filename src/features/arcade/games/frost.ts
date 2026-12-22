import type { Round } from "../contract";
import { cell, floor, inside, pieces, plus, same, vector } from "../grid";

export function create(): Round {
  const width = 6,
    depth = 6;
  const rocks = [cell(1, 1), cell(4, 1), cell(3, 3), cell(1, 4), cell(4, 4), cell(3, 5), cell(0, 2)];
  let player = cell(0, 5),
    moves = 0;
  let gems = [cell(2, 0), cell(5, 2), cell(2, 4), cell(1, 3)];
  return {
    width,
    depth,
    scenery: ["crystal", "#92faff", "tree", "#d1f0ff"],
    controls: "grid",
    input(input) {
      const d = vector(player, input);
      if (!d.x && !d.z) return;
      const start = player;
      for (;;) {
        const next = plus(player, d);
        if (!inside(next, width, depth) || rocks.some((q) => same(q, next))) break;
        player = next;
        gems = gems.filter((q) => !same(q, player));
      }
      if (start !== player) moves++;
    },
    status: () => ({
      instruction: "Slide across the crystals · rocks stop you",
      counter: 4 - gems.length + " / 4",
      outcome: !gems.length ? "won" : undefined,
      record: moves,
    }),
    scene: () => ({
      player,
      tiles: floor(width, depth, (p) => ({ color: (p.x + p.z) % 2 ? "#90dcfb" : "#aedffd", inset: "#dbfaff" })),
      pieces: [...pieces(rocks, "rock", "#3c5291"), ...pieces(gems, "crystal", "#ff70cf")],
    }),
  };
}
