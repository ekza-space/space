import { useEffect, useMemo } from "react";
import * as T from "three";
import { Kit, dispose, type XYZ } from "../academy/kit";
import {
  islandGates,
  groveTree,
  islands,
  bridgeEnd,
  landing,
  radius,
  inset,
  bridgeHalfWidth,
  type IslandGate,
} from "./islands";
import { routes } from "./navigation";

const flat: XYZ = [-Math.PI / 2, 0, 0];
const trim = "#495573",
  stone = "#e7f1ff",
  brass = "#edb365";
const colors = {
  Agora: ["#34436b","#da8a40","#ffdb9a"],
  Chess: ["#612fa6", "#9d60d6", "#e0abff"],
  Kids: ["#4763ab", "#ff6879", "#63eeea"],
  Omoba: ["#293064", "#ea496c", "#54deff"],
  Piano: ["#a54423", "#ee7935", "#ffcb5c"],
  Math: ["#00777c", "#22baa3", "#84f4c9"],
  Isles: ["#28744e", "#69b447", "#bafa7b"],
};

function bridge(k: Kit, id: IslandGate) {
  const tint = routes[id].tint,
    w = bridgeHalfWidth;
  const length = bridgeEnd - landing,
    z = (landing + bridgeEnd) / 2;
  k.box([0, -0.27, z], [w * 2 + 0.34, 0.4, length + 0.2], trim);
  k.box([0, -0.115, z], [w * 2, 0.24, length + 0.12], stone);
  for (const s of [-1, 1]) {
    k.box([s * (w + 0.07), 0.07, z], [0.18, 0.27, length], trim, undefined, 1);
    k.box([s * (w + 0.07), 0.22, z], [0.12, 0.04, length], tint, undefined, 2);
    k.box([s * 1.27, 0.011, z], [0.108, 0.01, length], colors[id][1]);
    for (let i = 0; i < 5; i++) {
      const t = landing + (length * i) / 4;
      k.cyl([s * w, 0.33, t], 0.105, 0.66, trim, 0.18, 8);
      k.cyl([s * w, 0.67, t], 0.108, 0.17, tint, 0.11, 8, 2);
      k.cyl([s * w, 0.79, t], 0.04, 0.08, brass, 0.12, 8, 1);
    }
    for (let i = 0; i < 3; i++) {
      const t = bridgeEnd - 1 - i * 5.9;
      k.bar([0, 0.021, t - 0.3], [s * 0.55, 0.021, t], 0.052, colors[id][1], 0.052, 6);
    }
  }
  for (let i = 1; i < 12; i++)
    k.box([0, 0.012, landing + (length * i) / 12], [2 * w, 0.009, 0.025], "#a3b2cc");
}

// Landmark silhouettes stay recognisable from the other side of the hall.
function landmark(k: Kit, id: IslandGate, x: number) {
  const tone = colors[id],
    z = 0.9;
  k.cyl([x, 0.22, z], 1.04, 0.44, trim, 1.15, 12);
  k.cyl([x, 0.48, z], 0.98, 0.11, brass, 1.06, 12, 1);
  if (id === "Agora") {
    k.cyl([x,2.1,z],.41,3.04,"#ffe7c0",.53,16);
    for(const y of [.68,.86,3.45,3.6]) k.cyl([x,y,z],.63,.13,brass,.63,16,1);
    k.box([x,3.81,z],[1.41,.27,1.41],"#ffeece");
    k.ball([x,4.35,z],[.32,.56,.32],tone[2],1,2);
  } else if (id === "Kids") {
    // Toy rockets at the edges of the deck leave the approach clear.
    const paint = x < 0 ? tone[1] : tone[2];
    k.cyl([x, 1.02, z], .43, .64, brass, .69, 12, 1);
    k.cyl([x, 1.37, z], .68, .3, paint, .58, 12);
    k.cyl([x, 2.4, z], .76, 1.8, "#fff5db", .68, 16);
    k.cyl([x, 3.85, z], .1, 1.1, paint, .77, 16);
    k.ball([x, 4.43, z], [.16, .16, .16], brass, 1, 2);
    k.ball([x, 2.66, z + .68], [.39, .39, .11], tone[0], 1);
    k.ring([x, 2.66, z + .7], .38, .072, brass);
    k.ball([x - .1, 2.79, z + .78], [.09, .09, .03], "#fff", 1, 2);
    for (const side of [-1, 1])
      k.ball([x + side * .76, 1.61, z], [.3, .92, .35], paint, 1, 0, [0, 0, -side * .46]);
  } else if (id === "Omoba") {
    // Two team beacons, matching the cores on opposite ends of the arena.
    const team = x < 0 ? tone[2] : tone[1];
    k.cyl([x, 1.26, z], 0.53, 1.45, tone[0], 0.89, 8);
    k.cyl([x, 2.01, z], 0.81, 0.31, brass, 0.53, 8, 1);
    k.cyl([x, 2.2, z], 0.81, 0.1, team, 0.81, 8, 2);
    k.add(new T.OctahedronGeometry(0.82).scale(1, 1.62, 1), team, [x, 3.78, z], [0, 0.39, 0], 1);
    k.ring([x, 3.78, z], 1.08, 0.05, team, [-1.25, 0, 0], 2);
  } else if (id === "Chess") {
    const c = x < 0 ? "#f7f1e2" : "#332452";
    k.cyl([x, 0.7, z], 0.87, 0.36, c, 0.98, 20);
    k.cyl([x, 1.82, z], 0.53, 1.96, c, 0.78, 20);
    k.cyl([x, 2.88, z], 0.87, 0.33, c, 0.61, 20);
    k.cyl([x, 3.12, z], 0.87, 0.27, c, 0.87, 20);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      k.box([x + 0.69 * Math.sin(a), 3.42, z + 0.69 * Math.cos(a)], [0.39, 0.4, 0.32], c, [0, a, 0]);
    }
    k.cyl([x, 1.05, z], 0.79, 0.11, brass, 0.81, 20, 1);
  } else if (id === "Piano") {
    for (let i = -2; i <= 2; i++) {
      const h = 3.36 + Math.sign(x) * i * 0.66;
      const px = x + i * 0.37;
      k.cyl([px, h / 2 + 0.5, z], 0.166, h, brass, 0.166, 12, 1);
      k.cyl([px, h + 0.53, z], 0.19, 0.13, "#fff3c9", 0.19, 12, 1);
      k.cyl([px, h + 0.6, z], 0.135, 0.015, trim, 0.135, 12);
      k.box([px, 1.29, z + 0.16], [0.17, 0.23, 0.015], trim);
    }
  } else if (id === "Math") {
    // Two open, faceted solids on plinths.
    const solid = x < 0 ? new T.IcosahedronGeometry(1.43) : new T.OctahedronGeometry(1.65);
    const lines = new T.EdgesGeometry(solid),
      pos = lines.attributes.position;
    for (let i = 0; i < pos.count; i += 2) {
      const p = (j: number): XYZ => [x + pos.getX(j), 2.7 + pos.getY(j), z + pos.getZ(j)];
      k.bar(p(i), p(i + 1), 0.052, tone[0], 0.052, 8, 1);
      k.ball(p(i), [0.104, 0.104, 0.104], brass, 0, 1);
    }
    k.ball([x, 2.7, z], [0.56, 0.56, 0.56], tone[1], 0);
    solid.dispose();
    lines.dispose();
  } else {
    k.cyl([x, 0.61, z], 0.92, 0.61, tone[0], 0.71, 16);
    k.cyl([x, 0.95, z], 0.94, 0.08, brass, 0.94, 16, 1);
    for(let i=0;i<4;i++) k.ball([x,1.48+i*.63,z],[.93-i*.15,.78,.93-i*.15],tone[i%2],1);
  }
}

function build(id: IslandGate) {
  const k = new Kit(),
    tint = routes[id].tint,
    tone = colors[id];
  bridge(k, id);
  k.cyl([0, -0.34, inset], radius, 0.63, trim, radius - 0.16, 48, 1);
  k.cyl([0, -0.7, inset], radius - 0.16, 0.12, tint, radius - 0.16, 48, 2);
  k.cyl([0, -1.03, inset], radius - 0.15, 0.6, "#a8b7d2", radius - 1, 48);
  k.cyl([0, -1.62, inset], radius - 1, 0.61, trim, 3.6, 24);
  k.cyl([0, -2.16, inset], 3.7, 0.54, tone[1], 1.6, 16, 1);
  k.cyl([0, -0.078, inset], radius, 0.18, stone, radius, 48);
  k.ring([0, 0.02, inset], radius - 0.23, 0.06, tone[1], flat);
  k.ring([0, 0.026, inset], radius - 0.53, 0.035, brass, flat);
  k.ring([0, 0.025, inset], 4.33, 0.032, tone[1], flat);
  for (let row = 0; row < 8; row++) {
    const z = 1.27 + row * 0.846;
    if (id === "Kids") {
      const tiles = ["#fc667d", "#ff995e", "#ffdc58", "#78da95", "#32d7df", "#6388ff", "#9d75fa", "#f285e4"];
      k.box([0, .03, z], [2.77, .03, .74], tiles[row]);
    } else if (id === "Chess") {
      for (let i = 0; i < 6; i++)
        k.box([(i - 2.5) * 0.81, 0.031, z], [0.8, 0.028, 0.843], (i + row) % 2 ? tone[0] : stone);
    } else if (id === "Piano") {
      k.box([0, 0.031, z], [4.03, 0.026, 0.81], "#fff4d9");
      k.box([0, 0.033, z + 0.404], [4.04, 0.027, 0.039], trim);
      if (![2, 6].includes(row)) k.box([-0.86, 0.055, z + 0.404], [2.25, 0.04, 0.45], "#272839");
    } else {
      for (const s of [-1, 1]) k.box([s * 1.36, 0.026, z], [0.19, 0.022, 0.7], tone[1]);
      if (id === "Math") k.box([0, 0.031, z], [row % 2 ? 1.16 : 0.66, 0.032, 0.024], tone[0]);
    }
  }
  for (const s of [-1, 1]) {
    landmark(k, id, 4.32 * s);
    // Small gardens mark the outer edge, leaving the central path clear.
    for (const planter of [
      [4.8, 4.72, 2.24],
      groveTree,
      [1.68, -3.3, 3.1],
    ] as const) {
      const [x, z, h] = planter;
      k.cyl([s * x, 0.18, z], 0.84, 0.36, trim, 0.72, 9);
      k.cyl([s * x, 0.38, z], 0.79, 0.075, tone[0], 0.81, 9);
      // The meadow supplies the branching trees on these plinths.
      if (planter === groveTree) continue;
      k.cyl([s * x, h * 0.43, z], 0.094, h * 0.85, "#785148", 0.2, 8);
      k.ball([s * x, h, z], [0.98, h * 0.39, 0.96], tone[1], 0);
      k.ball([s * (x + 0.47), h * 0.84, z + 0.54], [0.7, h * 0.25, 0.71], tone[2], 0);
      k.ball([s * (x - 0.3), h * 0.68, z - 0.17], [0.8, h * 0.26, 0.72], tone[0], 0);
    }
  }
  const model = k.finish();
  const { center, forward } = islands[id];
  model.position.set(center[0], 0, center[2]);
  model.rotation.y = Math.atan2(-forward[0], -forward[2]);
  return model;
}

export function IslandScenery() {
  const decks = useMemo(() => islandGates.map(build), []);
  useEffect(() => () => decks.forEach(dispose), [decks]);
  return (
    <>
      {decks.map((deck) => (
        <primitive key={deck.uuid} object={deck} dispose={null} />
      ))}
    </>
  );
}
