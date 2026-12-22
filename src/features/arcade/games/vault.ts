import type { Round } from "../contract";
import { cell, floor, inside, plus, same, vector, pieces } from "../grid";

export function create(): Round {
  const width = 5,
    depth = 5;
  const rocks = [cell(0, 1), cell(2, 2), cell(4, 3)];
  const goals = [cell(1, 0), cell(4, 1)];
  let player = cell(2, 4),
    boxes = [cell(1, 2), cell(3, 2)];
  const history: { player: typeof player; boxes: typeof boxes }[] = [];
  const open = (p: typeof player) => inside(p, width, depth) && !rocks.some((r) => same(r, p));
  const locked = (p: typeof player) => goals.some((q) => same(p, q));
  return {
    width,
    depth,
    scenery: ["cactus", "#48db9a", "rock", "#e17a42"],
    controls: "grid",
    action: "Undo",
    input(input) {
      if (input === "action") {
        const old = history.pop();
        if (old) {
          player = old.player;
          boxes = old.boxes;
        }
        return;
      }
      const d = vector(player, input),
        next = plus(player, d);
      if (same(next, player) || !open(next)) return;
      const index = boxes.findIndex((q) => same(q, next));
      const to = plus(next, d);
      if (index !== -1 && (!open(to) || boxes.some((q) => same(q, to)))) return;
      history.push({ player, boxes });
      player = next;
      boxes = boxes.map((q, i) => (i === index ? to : q));
    },
    status: () => ({
      instruction: "Push the boxes onto the sun seals",
      counter: boxes.filter(locked).length + " / 2",
      outcome: boxes.every(locked) ? "won" : undefined,
      record: history.length,
    }),
    scene: () => ({
      player,
      tiles: floor(width, depth, (p) =>
        locked(p) ? { color: "#ba6326", inset: "#ffed7a" } : { color: (p.x + p.z) % 2 ? "#dfa665" : "#edba77" },
      ),
      pieces: [
        ...pieces(rocks, "rock", "#974044"),
        ...pieces(goals, "seal", "#fff077"),
        ...pieces(boxes, "box", "#aa593a").map((b) => ({ ...b, color: locked(b.at) ? "#23c599" : b.color })),
      ],
    }),
  };
}
