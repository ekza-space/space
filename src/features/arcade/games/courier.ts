import type { Round } from "../contract";
import { cell, floor, inside, pieces, plus, same, vector, tenths } from "../grid";

export function create(): Round {
  const width = 6,
    depth = 5;
  const walls = [cell(1, 1), cell(1, 2), cell(3, 0), cell(3, 3), cell(4, 3), cell(4, 1)];
  const routes = [
    [cell(2, 4), cell(5, 1)],
    [cell(4, 0), cell(0, 2)],
    [cell(2, 0), cell(5, 4)],
  ];
  let player = cell(0, 4),
    delivered = 0,
    carrying = false,
    left = 45;
  const next = () => routes[delivered]?.[carrying ? 1 : 0];
  return {
    width,
    depth,
    scenery: ["pylon", "#68ddfa", "pylon", "#ff6faf"],
    controls: "grid",
    input(input) {
      const to = plus(player, vector(player, input));
      if (!inside(to, width, depth) || walls.some((p) => same(p, to))) return;
      player = to;
      if (next() && same(player, next())) {
        if (carrying) delivered++;
        carrying = !carrying;
      }
    },
    tick(time) {
      const remaining = Math.max(0, 45 - Math.floor(time));
      if (left === remaining) return false;
      left = remaining;
      return true;
    },
    status: (time) => ({
      instruction: carrying ? "Deliver to the pink flag" : "Pick up the glowing parcel",
      counter: delivered + " / 3 · " + left + "s",
      outcome: delivered === 3 ? "won" : left === 0 ? "lost" : undefined,
      record: tenths(time),
    }),
    scene: () => ({
      player,
      tiles: floor(width, depth, (p) =>
        next() && same(next(), p)
          ? { color: carrying ? "#ce4c89" : "#dd9143", inset: "#fff5ba" }
          : { color: "#295580", inset: "#44769e" },
      ),
      pieces: [
        ...pieces(walls, "pylon", "#4c95c0"),
        ...pieces(next() ? [next()] : [], carrying ? "flag" : "parcel", carrying ? "#ff4897" : "#ffbd43"),
        ...(carrying
          ? [
              {
                key: "carried",
                model: "parcel" as const,
                at: { ...player, y: 1.25 },
                color: "#ffc13c",
                scale: 0.54,
              },
            ]
          : []),
      ],
    }),
  };
}
