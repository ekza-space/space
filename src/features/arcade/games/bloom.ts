import type { Cell, Round } from "../contract";
import { cell, floor, inside, plus, same, vector } from "../grid";

export function create(): Round {
  const width = 3,
    depth = 3;
  let player = cell(1, 1),
    moves = 0;
  const flowers = Array.from({ length: 9 }, (_, i) => cell(i % 3, Math.floor(i / 3)));
  const open = flowers.map(() => true);
  function toggle(p: Cell) {
    flowers.forEach((f, i) => {
      if (Math.abs(f.x - p.x) + Math.abs(f.z - p.z) <= 1) open[i] = !open[i];
    });
  }
  // Scramble by legal moves, so the inverse is always a solution.
  for (const i of [0, 4, 5, 7]) toggle(flowers[i]);
  return {
    width,
    depth,
    scenery: ["tree", "#ff99d0", "flower", "#ff72bc"],
    controls: "grid",
    action: "Bloom",
    input(input) {
      if (typeof input === "object") player = input;
      else if (input !== "action") {
        const next = plus(player, vector(player, input));
        if (inside(next, width, depth)) player = next;
        return;
      }
      toggle(player);
      moves++;
    },
    status: () => ({
      instruction: "Tap to flip a flower and its neighbours",
      counter: open.filter(Boolean).length + " / 9",
      outcome: open.every(Boolean) ? "won" : undefined,
      record: moves,
    }),
    scene: () => ({
      player: cell(player.x - 0.13, player.z + 0.11),
      tiles: flowers.map((_, i) =>
        open[i] ? { color: "#cc6797", inset: "#ffaacc" } : { color: "#533768", inset: "#866191" },
      ),
      pieces: flowers.map((p, i) => ({
        key: "bud" + i,
        model: "flower",
        at: same(player, p) ? cell(p.x + 0.26, p.z - 0.21) : p,
        color: open[i] ? "#ff93cb" : "#7a69b4",
        scale: same(player, p) ? (open[i] ? 0.54 : 0.33) : open[i] ? 0.86 : 0.46,
      })),
    }),
  };
}
