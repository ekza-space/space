import type { Round } from "../contract";
import { cell, floor, lane } from "../grid";

export function create(random = Math.random): Round {
  const width = 5,
    depth = 5,
    goal = 7;
  let x = 2,
    caught = 0,
    missed = 0,
    target = Math.floor(random() * width),
    start = 0;
  const duration = () => 2.15 - 0.13 * caught;
  return {
    width,
    depth,
    scenery: ["planet", "#f9ad60", "planet", "#81d9ff"],
    controls: "lanes",
    input(input) {
      x = lane(input, x, width);
    },
    tick(time) {
      if (time - start < duration()) return false;
      if (x === target) caught++;
      else missed++;
      target = (target + 1 + Math.floor(random() * (width - 1))) % width;
      start = time;
      return true;
    },
    status: () => ({
      instruction: "Stand under the gold star · " + (3 - missed) + " lives",
      counter: caught + " / " + goal,
      outcome: caught === goal ? "won" : missed >= 3 ? "lost" : undefined,
      record: missed,
    }),
    scene() {
      const column = target,
        begin = start,
        span = duration();
      return {
        player: cell(x, 4),
        tiles: floor(width, depth, (p) =>
          p.z < 4
            ? { color: p.x === target ? "#885ab3" : "#423780", depth: 0.08 }
            : p.x === target
              ? { color: "#fb9851", inset: "#fff68a" }
              : { color: "#6452aa", inset: "#997aea" },
        ),
        pieces: [
          {
            key: "star",
            model: "star",
            color: "#ffd852",
            scale: 1.18,
            at: (t) => ({
              x: column,
              z: 4 - 3.75 * (1 - (t - begin) / span),
              y: 0.18 + 0.33 * (1 - (t - begin) / span),
            }),
          },
        ],
      };
    },
  };
}
