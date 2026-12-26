import * as T from "three";
import { Kit, seed, canvasMap, type XYZ } from "../../kit";
import { carve } from "../pieces";
import { exhibits } from "./museum";

const brass = "#be8850",
  ivory = "#ffe1a3",
  dark = "#102133",
  jade = "#166263";
const flat: XYZ = [-Math.PI / 2, 0, 0];
export const angle = (index: number) => ((index - 2) * Math.PI) / 5;

function plaque(year: string) {
  const texture = canvasMap(1024, 256);
  const c = texture.image.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "168px Georgia, serif";
  c.fillStyle = "#ffedc8";
  c.fillText(year, 512, 134);
  for (const sign of [-1, 1]) {
    c.fillStyle = "#ffbc66";
    c.fillRect(512 + sign * 317 - 95, 128, 190, 4);
    c.save();
    c.translate(512 + sign * 427, 130);
    c.rotate(Math.PI / 4);
    c.fillRect(-10, -10, 20, 20);
    c.restore();
  }
  texture.needsUpdate = true;
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1.46, 0.365),
    new T.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false }),
  );
  mesh.position.set(0, 0.485, 1.015);
  return mesh;
}
function alcove(index: number) {
  const k = new Kit();
  const active = index < exhibits.length;
  // Paired arches and a pierced sunburst frame the silhouette.
  for (const sign of [-1, 1]) {
    const x = 1.63 * sign;
    k.cyl([x, 1.68, -1], 0.12, 3.36, dark, 0.15, 12);
    for (const y of [0.17, 0.39, 3.07, 3.27]) k.cyl([x, y, -1], 0.175, 0.07, brass, 0.175, 12, 1);
    k.cyl([x, 1.7, -0.85], 0.013, 2.38, ivory, 0.013, 6, 2);
    k.ball([x, 2.94, -0.85], [0.07, 0.15, 0.07], ivory, 0, 2);
    for (const r of [1.46, 1.51]) k.bar([sign * r, 0, -1], [sign * r, 3.21, -1], 0.013, brass);
  }
  for (const r of [1.46, 1.51, 1.7])
    k.add(new T.TorusGeometry(r, 0.018, 6, 42, Math.PI), brass, [0, 3.21, -1], undefined, 1);
  k.box([0, 2.3, -1.47], [4.8, 5.2, 0.15], index % 2 ? "#14334c" : "#103943");
  k.box([0, 5.45, -1.5], [4.8, 1.1, 0.16], dark);
  for (const x of [-1.12, -0.93, 0.93, 1.12]) k.box([x, 2.37, -1.3], [0.03, 4.75, 0.075], jade);
  const center = 2.49;
  for (let i = 0; i < 48; i++) {
    const a = (2 * Math.PI * i) / 48,
      sn = Math.sin(a),
      cs = Math.cos(a);
    const r = i % 6 === 0 ? 1.46 : i % 2 === 0 ? 1.31 : 1.21;
    k.bar([sn * 0.98, center + cs * 0.98, -1.14], [sn * r, center + cs * r, -1.14], 0.009, brass, 0.006, 5, 1);
    if (i % 6 === 0) k.ball([sn * 1.36, center + cs * 1.36, -1.13], [0.041, 0.041, 0.041], ivory, 0, 2);
  }
  for (const r of [0.88, 0.95, 1.16])
    k.ring([0, center, -1.17], r, 0.012, r === 0.95 ? "#65d3bb" : brass, [0, 0, 0], r === 0.95 ? 2 : 1);
  if (active) {
    k.cyl([0, 0.075, 0], 1.28, 0.14, dark, 1.39, 32);
    k.cyl([0, 0.15, 0], 1.23, 0.019, brass, 1.26, 32, 1);
    k.cyl([0, 0.22, 0], 1.01, 0.13, jade, 1.13, 32);
    k.cyl([0, 0.485, 0], 0.95, 0.45, dark, 0.95, 32);
    k.box([0, 0.485, 0.882], [1.53, 0.39, 0.244], dark);
    for (const y of [0.29, 0.68]) k.box([0, y, 1.007], [1.55, 0.014, 0.02], brass, undefined, 1);
    k.cyl([0, 0.72, 0], 1.07, 0.07, brass, 1.02, 32, 1);
    k.cyl([0, 0.81, 0], 1, 0.12, jade, 1.06, 32);
    k.ring([0, 0.867, 0], 0.92, 0.025, "#86ffe9", flat, 2);
    k.cyl([0, 0.904, 0], 0.817, 0.084, dark, 0.874, 32);
    k.ring([0, 0.94, 0], 0.78, 0.013, brass, flat);
    const piece = carve((["q", "r", "k", "b", "n"] as const)[index], "w");
    const box = new T.Box3().setFromObject(piece);
    const scale = 2.16 / (box.max.y - box.min.y);
    piece.scale.setScalar(scale);
    piece.rotation.y = index === 4 ? 0.38 : 0.31;
    piece.position.y = 0.95 - box.min.y * scale;
    k.group.add(piece, plaque(exhibits[index].game.day.slice(0, 4)));
  }
  const group = k.finish();
  const a = angle(index);
  group.position.set(Math.sin(a) * 5.75, 0, -Math.cos(a) * 5.75);
  group.rotation.y = -a;
  return group;
}

export function hall() {
  const k = new Kit();
  for (let x = -7; x <= 7; x++)
    for (let z = -7; z <= 7; z++)
      if (x * x + z * z < 66)
        k.box([x, -0.041, z], [0.995, 0.08, 0.995], (x + z) % 2 ? "#173243" : "#244556", undefined, 1);
  for (const r of [1.75, 1.82, 3.49, 3.61, 4.05, 4.11, 5.78]) k.ring([0, 0.002, 0], r, 0.014, brass, flat);
  for (let i = 0; i < 80; i++) {
    const a = (i * Math.PI) / 40;
    const axis = new T.Vector3(Math.sin(a), 0, Math.cos(a));
    const mark = (r: number): XYZ => axis.clone().multiplyScalar(r).setY(0.006).toArray();
    k.bar(mark(3.65), mark(i % 4 === 0 ? 4.03 : 3.76), 0.008, brass);
    if (i % 4 === 0) k.box(mark(3.29), [0.116, 0.01, 0.116], brass, [0, a + 0.785, 0], 1);
  }
  for (let i = 0; i < 10; i++) k.group.add(alcove(i));
  for (const r of [3.4, 5.7, 6.6]) k.ring([0, 5.15, 0], r, 0.035, brass, flat);
  const random = seed(711);
  for (let i = 0; i < 650; i++) {
    const x = (random() - 0.5) * 12,
      z = (random() - 0.5) * 12;
    if (x * x + z * z < 7) continue;
    const sz = 0.004 + random() ** 3 * 0.018;
    k.ball([x, random() * 7, z], [sz, sz, sz], i % 3 ? "#ffdb93" : "#90ebeb", 0, 2);
  }
  return k.finish();
}
