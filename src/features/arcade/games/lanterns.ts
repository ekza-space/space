import type { Direction, Round } from "../contract";
import { cell, directions, floor, plus, same } from "../grid";

const order: Direction[] = ["up", "right", "down", "left"];
const colors = ["#ffc957", "#ff8199", "#80efff", "#bc93ff"];
const center = cell(1, 1);
const pads = order.map((d) => plus(center, directions[d]));
export function create(random = Math.random): Round {
  const sequence = [Math.floor(random() * 4)];
  for (let i = 0; i < 4; i++) sequence.push((sequence[i] + 1 + Math.floor(random() * 3)) % 4);
  let round = 1,
    answered = 0,
    failed = false;
  let start = 0.65,
    lit = -1,
    until = 0,
    watch = true;
  const count = () => round + 2;
  return {
    width: 3,
    depth: 3,
    scenery: ["tree", "#6bd78f", "tree", "#c4f78f"],
    controls: "pads",
    tick(time) {
      if (!watch) {
        if (lit !== -1 && time >= until) {
          lit = -1;
          return true;
        }
        return false;
      }
      const slot = (time - start) / 0.88;
      if (slot >= count()) {
        lit = -1;
        watch = false;
        return true;
      }
      const next = slot >= 0 && slot % 1 < 0.68 ? sequence[Math.floor(slot)] : -1;
      if (next === lit) return false;
      lit = next;
      return true;
    },
    input(input, time) {
      if (watch || input === "action") return;
      const key = typeof input === "string" ? order.indexOf(input) : pads.findIndex((p) => same(p, input));
      if (key < 0) return;
      lit = key;
      until = time + 0.29;
      if (key !== sequence[answered]) {
        failed = true;
        return;
      }
      answered++;
      if (answered === count() && round < 3) {
        round++;
        answered = 0;
        watch = true;
        start = time + 0.8;
      }
    },
    status: (time) => ({
      instruction: watch ? "Watch the fireflies" : "Repeat the pattern · " + answered + " / " + count(),
      counter: "Round " + round + " / 3",
      outcome: failed ? "lost" : answered === 5 ? "won" : undefined,
      record: Math.round(time * 10) / 10,
    }),
    scene: () => ({
      player: center,
      tiles: floor(3, 3, (p) => {
        const i = pads.findIndex((q) => same(q, p));
        if (i === -1) return same(p, center) ? { color: "#468c66" } : { hidden: true };
        return { color: i === lit ? "#fff8bb" : "#23664e", inset: colors[i] };
      }),
      pieces: pads.map((at, i) => ({
        key: "fly" + i,
        model: "fly",
        at,
        color: i === lit ? "#ffffbe" : colors[i],
        scale: i === lit ? 1.55 : 0.74,
      })),
    }),
  };
}
