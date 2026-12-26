import type { Curve } from "./flight";

// One coordinate transform for the 3D flight, line plot and pointer input.
export function plot(q: Curve, w: number, h: number) {
  const left = w < 500 ? 38 : 58,
    right = w < 500 ? 25 : 44;
  const base = h - Math.max(58, h * 0.22);
  const ceiling = Math.ceil(Math.max(q.max, q.field) / 5) * 5;
  const top = Math.min(87, h * 0.22);
  const sx = (w - left - right) / q.end,
    sy = (base - top) / ceiling;
  const x = (t: number) => left + t * sx,
    y = (v: number) => base - v * sy;
  const at = (t: number) => [x(t), y(q.height(t))] as const;
  const arc = (t: number) => "M" + at(0) + " Q" + x(t / 2) + "," + y(q.c + (q.b * t) / 2) + " " + at(t);
  return { x, y, sx, sy, at, arc, base, top, ceiling, left, right: w - right };
}
