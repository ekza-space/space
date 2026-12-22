import type { Piece, Round } from "../contract";
import { cell, floor, inside, plus, same, vector, tenths } from "../grid";

export function create(): Round {
  const width = 5,
    depth = 7;
  const home = cell(2, 6),
    finish = cell(2, 0);
  let player = home,
    lives = 3,
    safeUntil = 0;
  const crabs: Piece[] = [];
  for (const [z, speed, offset] of [
    [1, 1.54, 2.7],
    [2, -1.24, 0.5],
    [4, -1.49, 1.8],
    [5, 1.12, 0.3],
  ]) {
    for (let i = 0; i < 2; i++) {
      const at = (t: number) => cell(((((t * speed + offset + i * 3.9) % 7.8) + 7.8) % 7.8) - 1.35, z);
      crabs.push({ key: z + "-" + i, at, model: "crab", color: "#ff7756", scale: 0.88, mirror: speed < 0 });
    }
  }
  function collision(time: number) {
    if (time < safeUntil) return false;
    for (const crab of crabs) {
      const p = typeof crab.at === "function" ? crab.at(time) : crab.at;
      if (p.z === player.z && Math.abs(p.x - player.x) < 0.54) {
        lives--;
        player = home;
        safeUntil = time + 0.6;
        return true;
      }
    }
    return false;
  }
  return {
    width,
    depth,
    scenery: ["coral", "#fc787a", "coral", "#ffd154"],
    controls: "grid",
    input(input, time) {
      const next = plus(player, vector(player, input));
      if (time >= safeUntil && inside(next, width, depth)) {
        player = next;
        collision(time);
      }
    },
    tick: collision,
    status: (time) => ({
      instruction: "Avoid the crabs · reach the flag",
      counter: lives + " lives",
      outcome: same(player, finish) ? "won" : lives === 0 ? "lost" : undefined,
      record: tenths(time),
    }),
    scene: () => ({
      player,
      tiles: floor(width, depth, (p) =>
        p.z % 3 === 0
          ? { color: "#ffc77c", inset: same(p, finish) ? "#fff9bb" : undefined }
          : { color: p.z % 2 ? "#1686a0" : "#21b9b9", depth: 0.14 },
      ),
      pieces: [...crabs, { key: "finish", model: "flag", color: "#fff284", at: finish }],
    }),
  };
}
