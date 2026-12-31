import { Kit, type XYZ } from "../kit";
import { shape, line, panel, skin, blush, ink, gold, ivory, shoe, fabric, facing } from "./sculpt";

function trousers(k: Kit, s: number) {
  const charcoal = "#303339";
  const x = s * 11,
    z = s * 5;
  const foot = new Kit();
  shape(foot, ink, [
    [0.15, 5, 12, 4],
    [1.6, 5.25, 12.5, 4],
    [2.5, 5, 12, 4],
  ]);
  shape(foot, shoe, [
    [1.8, 5.2, 12.6, 4],
    [4.4, 5.1, 12.3, 4],
    [6.3, 4.7, 10, 2],
    [9.3, 4.2, 6],
    [14, 4, 5],
  ]);
  foot.group.position.set(x, 0, z);
  foot.group.rotation.y = s > 0 ? 0.16 : -0.31;
  k.group.add(foot.finish());
  shape(
    k,
    charcoal,
    [
      [7.6, 7.6, 8.5, z + 0.7, x],
      [10.5, 7.8, 8.5, z, x],
      [14, 7.3, 7.6, z, x],
      [40, 7, 7.6, z - 0.6, x],
      [54, 7.35, 8.1, z * 0.73 + 1, x],
      [59, 7.2, 7.8, z * 0.72, x],
      [79, 8.9, 9, z * 0.22, 9.3 * s],
      [89, 8.6, 8.3, z * 0.09, 8.5 * s],
      [93, 7, 7, 0, s * 7],
    ],
    12,
  );
}

function folio(k: Kit) {
  // The right hand supports the spine. Fingers curl over the cover.
  const book = new Kit();
  for (const z of [-1.46, 1.46]) book.box([0, 0, z], [20, 27, 0.42], "#672734");
  book.box([0, 0, 0], [19.25, 26.4, 2.7], "#edd6a7");
  book.box([-9.66, 0, 0], [1, 27, 3.17], "#511e29");
  for (const y of [-10.7, -9.6, 9.6, 10.7]) book.box([-9.5, y, 0], [1.45, 0.23, 3.42], gold);
  book.box([-7.75, 0, 1.7], [0.15, 26.8, 0.1], gold);
  book.ring([1, 4, 1.71], 2, 0.105, gold);
  book.ring([1, 4, 1.71], 1.3, 0.09, gold);
  book.box([1, 4, 1.75], [1.09, 1.09, 0.18], gold, [0, 0, 0.785]);
  book.group.position.set(-5.3, 116, 17.1);
  book.group.rotation.set(-0.19, -0.18, 0.18);
  k.group.add(book.finish());
  k.ball([-8, 102.7, 19.5], [5.3, 3.6, 3.15], skin, 2, 0, [0, 0, -0.17]);
  for (let i = 0; i < 4; i++) {
    const x = -8.5 + i * 1.72;
    const h = [5.7, 6, 5.4, 4.3][i];
    line(k, i === 3 ? blush : skin, 0.93, [x - 1, 102, 21.5], [x, 103.3, 21.8], [x + 1, 101 + h, 21.25]);
    k.ball([x + 1, 101 + h, 21.25], [0.92, 1, 0.92], skin);
  }
  line(k, skin, 1.17, [-11, 103, 19], [-13, 104.5, 19.7], [-13.4, 107.4, 18]);
  k.ball([-13.4, 107.4, 18], [1.18, 1.24, 1.17], skin);
}

export function stance() {
  const k = new Kit();
  for (const s of [-1, 1]) trousers(k, s);
  return k.finish();
}

export function jacket() {
  const k = new Kit();
  shape(k, skin, [
    [138, 6.6, 6, 0],
    [146, 5.8, 5.8, 0],
    [152, 5.35, 5.5, 0.4],
    [158, 6.4, 6.3, 1],
  ]);
  shape(k, fabric, [
    [85, 21, 14.4, -0.25],
    [94, 20.3, 13.6, -0.6],
    [109, 15, 10.9],
    [115, 15.2, 11],
    [128, 18.3, 13.9, 1],
    [135, 18.7, 13, 0.4],
    [142, 20, 10],
    [145, 17.8, 8.8],
    [148, 8, 7.8],
  ]);
  shape(k, ivory, [
    [140, 9.6, 9, 1],
    [145, 8.3, 7.2, 1],
    [149.5, 6.5, 6.7, 0.3],
  ]);
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, z: number): XYZ => [s * x, y, z];
    // At each horizontal seam the shirt, lapel and piping share an edge.
    const seams = [
      [116, 0, 13, 0, 13, 13],
      [128, 3.8, 15.8, 9, 14.1, 15.65],
      [135, 5, 14.25, 13, 10.96, 14.2],
      [138, 5.6, 13.12, 14.3, 9.34, 13],
      [139.5, 5.8, 12.34, 10.1, 10.34, 12.4],
      [141, 6, 11.87, 13.9, 8.62, 11.9],
      [145, 6.7, 9.4, 10.2, 8.14, 10.15],
      [148, 6, 6.37, 7.88, 5.1, 8.24],
    ];
    for (let i = 1; i < seams.length; i++) {
      const [y, a, u, b, v, w] = seams[i - 1],
        [Y, A, U, B, V, W] = seams[i];
      panel(k, ivory, p(0, y, w), p(a, y, u), p(A, Y, U), p(0, Y, W));
      panel(k, facing, p(a, y, u), p(b, y, v), p(B, Y, V), p(A, Y, U));
      k.bar(p(a, y, u), p(A, Y, U), 0.22, "#162f2e");
    }
    panel(k, "#d9b78d", p(0, 142, 12.24), p(5.58, 145, 10.4), p(4.5, 136, 14.8));
    panel(k, ivory, p(0.1, 144, 11.6), p(5.68, 146.6, 9.4), p(5, 139, 14.58));
    k.box(p(12.1, 98, 9.1), [10.9, 2.2, 1.08], facing, [0.03, s * 0.51, s * 0.08]);
    k.ball(p(18.14, 139.5, 0.1), [5.96, 5.52, 7.3], fabric, 2);
  }
  for (const y of [106, 113]) k.ball([0.2, y, 11.38], [0.97, 0.97, 0.56], gold, 1, 1);
  k.ball([10, 136, 12.54], [1.15, 1.15, 0.68], gold, 1, 1);
  k.ball([10, 136, 13.06], [0.69, 0.69, 0.27], ivory);
  k.bar([-18.7, 139.5, 0.2], [-25, 110, 5.1], 4.95, fabric, 5.9, 12);
  k.ball([-25, 110, 5.1], [5, 5.1, 5], fabric);
  k.bar([-25, 110, 5.1], [-13, 103.5, 17.6], 3.7, fabric, 5.08, 12);
  k.bar([-13.5, 103.8, 17], [-12.1, 103, 18.4], 3.53, ivory, 3.63);
  folio(k);
  return k.finish();
}
