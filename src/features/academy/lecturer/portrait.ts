import * as T from "three";
import { Kit, type XYZ } from "../kit";
import { shape, line, panel, skin, blush, ink, gold, ivory } from "./sculpt";

function coiffure(k: Kit) {
  const silver = "#c7c1b6",
    pewter = "#847e78",
    light = "#eee4ce",
    shadow = "#645f60";
  // Nape and low chignon, with overlapping sweeps from an asymmetric part.
  shape(k, pewter, [
    [-8, 4, 4, -6],
    [-4, 8.7, 7, -4],
    [2, 10.15, 8.9, -3],
    [7, 10.3, 9.3, -2],
    [11, 8.6, 8, -1],
    [14, 5.3, 5, -1],
    [15, 0.7, 1, -1],
  ]);
  k.ball([0, -4, -11.1], [6.9, 6.6, 5.6], shadow, 2);
  k.ball([0, -4.8, -12], [6.6, 5.9, 5], pewter, 2);
  for (const s of [-1, 1]) {
    k.ball([s * 8.46, 5.61, -0.65], [2.28, 6.32, 7.9], silver, 2, 0, [0.44, 0, s * 0.14]);
    line(k, pewter, 0.52, [s * 8.2, 6, 6.6], [s * 10, 3.8, 2.4], [s * 9.51, -0.6, -4], [s * 5.2, -4, -8.5]);
    line(
      k,
      light,
      0.33,
      [s * 8.35, 6.8, 6.7],
      [s * 10.35, 4.8, 1.7],
      [s * 9.63, 1.1, -4],
      [s * 5.2, -2.8, -8.5],
    );
    line(k, silver, 0.38, [s * 8.4, 6.7, 6], [s * 9.5, 2.1, 4], [s * 9, -1.7, 2.6]);
  }
  // Individually tapered locks wrap around the skull rather than a flat fringe.
  shape(k, silver, [
    [3.2, 0.3, 0.45, 4, -9],
    [6, 2.4, 4, 4.3, -7.7],
    [8.8, 4.6, 5.6, 4.4, -5.7],
    [11.3, 6.8, 6.2, 4.1, -2.8],
    [13.2, 6.5, 5.2, 3.3, -1.8],
    [15, 4, 3.2, 2, -1],
    [15.65, 0.6, 0.7, 1.5, -1],
  ]);
  shape(k, silver, [
    [4, 0.4, 1, 3.7, 9],
    [7.7, 3, 5.4, 3.2, 7.1],
    [10, 3.7, 6, 3.2, 5.4],
    [13, 3.2, 4.3, 2, 4.4],
    [14.5, 0.4, 0.4, 1.3, 3],
  ]);
  for (const [h, c] of [
    [0, pewter],
    [0.73, light],
    [2, light],
  ] as const) {
    line(
      k,
      c,
      0.17,
      [3, 10.4 + h, 8.6 - h * 0.38],
      [-1, 10.6 + h, 10.25 - h * 0.31],
      [-6, 8 + h, 9.9 - h * 0.07],
      [-9.7, 5.7 + h, 6.3],
      [-10, 2 + h, -1],
    );
  }
  line(k, light, 0.23, [3.2, 11, 8.2], [6.1, 10, 9], [9.6, 7.6, 6], [10, 5, 1.5]);
}

export function portrait() {
  const k = new Kit(),
    eyes = new Kit(),
    mouth = new Kit();
  // Cheeks, jaw and forehead. The origin lies on the eye line.
  shape(
    k,
    skin,
    [
      [-11.7, 1.7, 2.7, 5.35],
      [-10.5, 4.3, 5.4, 3.46],
      [-7, 6.99, 7.5, 1.9],
      [-3, 8.75, 9.3, 0.5],
      [-1.3, 9.15, 9.7, 0.3],
      [0.6, 9, 9.4, 0.15],
      [2.1, 9.2, 10, 0],
      [6.2, 9.2, 9.95, -0.2],
      [10.5, 7.5, 8, -1],
      [12.6, 3.6, 5, -1],
    ],
    24,
  );
  coiffure(k);
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, z: number): XYZ => [s * x, y, z];
    k.ball(p(8.9, -2.1, 0.4), [1.16, 2.63, 1.48], skin, 1);
    k.ball(p(9.4, -4.72, 1.46), [0.62, 0.65, 0.6], gold, 1, 1);
    k.ball(p(9.36, -5.66, 1.46), [0.55, 0.75, 0.56], ivory, 1);
    // Upper lid, iris and brow sit under thin, slightly upswept frames.
    const tilt: XYZ = [0, s * 0.355, s * 0.08];
    eyes.ball(p(3.87, -0.08, 9.02), [2.02, 0.82, 0.59], "#f0dac3", 2, 0, tilt);
    eyes.ball(p(3.88, -0.08, 9.6), [0.78, 0.78, 0.26], ink, 2, 0, tilt);
    eyes.ball(p(3.64, 0.17, 9.89), [0.18, 0.18, 0.1], ivory, 1, 2);
    line(eyes, ink, 0.19, p(1.84, -0.16, 9.63), p(3.72, 0.6, 9.46), p(5.15, 0.55, 8.78), p(6.26, 0.79, 7.87));
    line(
      k,
      "#563932",
      0.315,
      p(1.85, 2.88, 10.06),
      p(4.5, 3.07, 8.92),
      p(6.07, 2.95, 7.65),
      p(7.5, 2.21, 5.94),
    );
    const frame = [
      p(1.06, 1.02, 11.43),
      p(4, 1.42, 10.97),
      p(7.95, 1.33, 9.3),
      p(7.18, -1.37, 9.46),
      p(5.63, -2.44, 10.21),
      p(3.21, -2.53, 11.02),
      p(1.72, -1.47, 11.31),
    ];
    const path = new T.CatmullRomCurve3(
      frame.map((v) => new T.Vector3(...v)),
      true,
    );
    k.add(new T.TubeGeometry(path, 32, 0.155, 6, true), ink, [0, 0, 0]);
    line(k, ink, 0.15, ...frame.slice(0, 3));
    line(k, gold, 0.147, p(7.98, 1.14, 9.31), p(9.76, 1.24, 2.77), p(9.56, 0.7, -0.54));
  }
  k.bar([-1.26, 0.42, 11.34], [1.26, 0.42, 11.34], 0.16, gold);
  panel(k, "#dfa481", [-0.62, 1, 9.58], [-1.44, -4, 9.79], [0, -3.94, 12.37], [0.54, 1, 9.58]);
  panel(k, "#c48564", [0.54, 1, 9.58], [0, -3.94, 12.37], [1.42, -4, 9.75]);
  panel(k, "#a4624b", [-1.44, -4, 9.79], [0, -4.68, 9.87], [1.42, -4, 9.75], [0, -3.94, 12.37]);
  mouth.ball([0, -0.04, 0], [2.08, 0.56, 0.4], "#803437", 2);
  line(
    mouth,
    "#873837",
    0.19,
    [-2.65, 0.64, -0.46],
    [-1.2, 0.17, 0.19],
    [0, 0, 0.32],
    [1.2, 0.17, 0.19],
    [2.65, 0.64, -0.46],
  );
  mouth.group.position.set(0, -6.61, 9.5);
  const head = k.finish();
  head.position.set(0, 163, 1.5);
  head.add(eyes.finish(), mouth.finish());
  return { head, eyes: eyes.group, lips: mouth.group };
}
