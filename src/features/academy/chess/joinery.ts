import { Kit } from "../kit";

export const walnut = "#673e28",
  rail = "#38261c",
  leather = "#71452e",
  ivory = "#f1dfbc",
  ebony = "#393633";
export const lightSquare = "#e6cda3",
  darkSquare = "#82563d";

// Seat centre at the origin, facing -Z. Both the lobby and board views
// use the same splayed frame, curved leather cushion and backrest.
export function armchair(k: Kit, x = 0, side = 0) {
  const angle = (side * Math.PI) / 2;
  const at = (u: number, y: number, v: number): [number, number, number] => [
    x + u * Math.cos(angle) + v * Math.sin(angle),
    y,
    v * Math.cos(angle) - u * Math.sin(angle),
  ];
  for (const u of [-0.235, 0.235]) {
    for (const v of [-0.19, 0.19]) {
      k.bar(at(u * 1.12, 0.001, v * 1.28), at(u, 0.45, v), 0.021, rail, 0.035, 7);
      k.bar(at(u, 0.43, v), at(u, 0.65, v), 0.019, rail, 0.019, 7);
    }
    k.box(at(u, 0.651, 0), [0.062, 0.044, 0.51], walnut, [0, angle, 0]);
    k.bar(at(u, 0.43, 0.21), at(u, 0.909, 0.269), 0.029, rail, 0.026, 8);
  }
  k.box(at(0, 0.41, 0), [0.496, 0.07, 0.456], rail, [0, angle, 0]);
  k.ball(at(0, 0.463, 0), [0.29, 0.073, 0.27], leather, 2, 1, [0, angle, 0]);
  k.box(at(0, 0.804, 0.25), [0.522, 0.259, 0.072], leather, [0, angle, 0]);
  k.box(at(0, 0.935, 0.25), [0.53, 0.031, 0.083], walnut, [0, angle, 0]);
  for (const u of [-0.21, 0.21]) k.ball(at(u, 0.811, 0.29), [0.012, 0.012, 0.012], "#b49265", 0, 1);
}
