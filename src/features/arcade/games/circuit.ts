import type { Round } from "../contract";
import { cell, floor, inside, plus, same, vector } from "../grid";

export function create(): Round {
  const width = 5,
    depth = 4;
  const gap = ({ x, z }: { x: number; z: number }) => z === 1 && x > 0 && x < 4;
  const trail = [cell(0, 3)];
  const player = () => trail[trail.length - 1];
  let moves = 0;
  return {
    width,
    depth,
    scenery: ["pylon", "#6dedff", "planet", "#6cffd7"],
    controls: "grid",
    action: "Undo",
    input(input) {
      if (input === "action") {
        if (trail.length > 1) trail.pop();
        return;
      }
      const next = plus(player(), vector(player(), input));
      if (!inside(next, width, depth) || gap(next)) return;
      const old = trail.findIndex((p) => same(p, next));
      if (old >= 0 && old === trail.length - 2) trail.pop();
      else if (old < 0) trail.push(next);
      else return;
      moves++;
    },
    status: () => ({
      instruction: "Light every tile · step back to undo",
      counter: trail.length + " / 17",
      outcome: trail.length === 17 ? "won" : undefined,
      record: moves,
    }),
    scene: () => ({
      player: player(),
      tiles: floor(width, depth, (p) =>
        gap(p)
          ? { hidden: true }
          : trail.some((q) => same(q, p))
            ? { color: "#26cbb6", inset: "#c2fff6" }
            : { color: "#25496f", inset: "#5986ac" },
      ),
      pieces: [{ key: "core", model: "planet", at: cell(2, 1), color: "#76ffe4", scale: 0.8 }],
    }),
  };
}
