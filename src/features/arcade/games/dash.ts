import type { Piece, Round } from "../contract";
import { cell, floor, lane } from "../grid";

const course = [1, 0, -1, 2, 1, -1, 0, 2, 1, -1, 1, -1];
export function create(): Round {
  const width = 3,
    depth = 6;
  let x = 1,
    passed = 0,
    hits = 0,
    start = 0,
    jump = -2;
  const duration = () => 1.9 - passed * 0.066;
  const height = (t: number) => Math.max(0, 1.34 * (1 - ((t - jump - 0.43) / 0.43) ** 2));
  return {
    width,
    depth,
    scenery: ["cactus", "#f99c45", "crystal", "#ffbd56"],
    controls: "lanes",
    action: "Jump",
    input(input, time) {
      if (input === "action" || input === "up") {
        if (time - jump >= 0.86) jump = time;
      } else x = lane(input, x, width);
    },
    tick(time) {
      const contact = start + duration();
      if (time < contact) return false;
      const obstacle = course[passed];
      if (obstacle === -1 ? height(contact) < 0.43 : obstacle === x) hits++;
      passed++;
      start = contact;
      return true;
    },
    status: () => ({
      instruction:
        course[passed] === -1 ? "Jump the rail as it reaches you" : "Dodge the cones · " + (3 - hits) + " lives",
      counter: passed + " / " + course.length,
      outcome: hits === 3 ? "lost" : passed === course.length ? "won" : undefined,
      record: hits,
    }),
    scene() {
      const column = course[passed],
        begin = start,
        span = duration(),
        rail = column === -1;
      const hazard: Piece = {
        key: "hazard",
        model: rail ? "fence" : "cone",
        color: rail ? "#ffcf51" : "#ff4a3c",
        at: (t) => cell(rail ? 1 : column, (5 * (t - begin)) / span),
      };
      return {
        player: (t) => ({ x, y: height(t), z: 5 }),
        tiles: floor(width, depth, (p) => ({
          color: p.z === 5 ? "#b95462" : "#684364",
          inset: p.z === 5 ? "#ffefa1" : "#995371",
        })),
        pieces: column === undefined ? [] : [hazard],
      };
    },
  };
}
