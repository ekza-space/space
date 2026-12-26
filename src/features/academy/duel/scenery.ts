import * as T from "three";
import { Kit, halo, seed, type XYZ } from "../kit";
export const teams = [
  {
    light: "#50ffed",
    roof: "#13778d",
    edge: "#176090",
    grass: "#448885",
    leaf: "#68ecbb",
    base: "#193761",
    trim: "#a8edff",
  },
  {
    light: "#ffb453",
    roof: "#bd363e",
    edge: "#85345e",
    grass: "#955952",
    leaf: "#ff7550",
    base: "#542a4e",
    trim: "#ffe0a2",
  },
];
const flat: XYZ = [-Math.PI / 2, 0, 0];
const slate = "#323755",
  ivory = "#ced6ed",
  gold = "#e89c53";
export function citadel(side: number) {
  const k = new Kit(),
    f = teams[side],
    sign = side ? 1 : -1,
    r = seed(672 + side);
  const pos = (x: number, y: number, z: number): XYZ => [x * sign, y, z];
  // Broken basalt columns under a floating, tiered island.
  k.cyl([0, -2.3, 0], 3.82, 3.8, slate, 0.75, 12);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * 2 * Math.PI,
      h = 0.8 + 3 * r();
    k.cyl(
      [3 * Math.cos(a), -0.66 - h / 2, 3 * Math.sin(a)],
      0.74,
      h,
      ["#3b3e65", "#535781", f.base, slate][i % 4],
      0.15 + r() * 0.43,
      5,
    );
  }
  k.cyl([0, -0.55, 0], 3.85, 0.56, f.base, 3.66, 16);
  k.cyl([0, -0.35, 0], 3.88, 0.085, f.light, 3.88, 16, 2);
  k.cyl([0, -0.2, 0], 3.96, 0.29, f.grass, 3.88, 16);
  k.cyl([0, -0.045, 0], 3.58, 0.12, "#787687", 3.68, 16);
  k.cyl([0, 0.02, 0], 3.39, 0.06, "#b2b4cf", 3.45, 16);
  k.ring([0, 0.061, 0], 3.1, 0.035, gold, flat);
  const spire = (x: number, z: number, size: number, top: number, spire: boolean) => {
    const at = (y: number) => pos(x, y, z);
    const part = (y: number, rad: number, h: number, color: string, base = rad, style = 0) =>
      k.cyl(at(y), rad * size, h, color, size * base, 10, style);
    part(0.28, 1.15, 0.5, slate, 1.35);
    part(top / 2, 1, top, ivory, 1.12);
    part(0.68, 1.14, 0.33, f.base);
    part(top - 0.31, 1.17, 0.54, f.base, 1.03);
    part(top - 0.36, 1.19, 0.11, f.light, 1.19, 2);
    part(top, 1.23, 0.25, gold, 1.17, 1);
    part(top + 0.11, 1.28, 0.13, ivory);
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5,
        px = x + size * 1.04 * Math.sin(a),
        pz = z + size * 1.04 * Math.cos(a);
      k.box(pos(px, top * 0.53, pz), [0.25 * size, top * 0.53, 0.13 * size], f.base, [0, a * sign, 0]);
      k.box(
        pos(px + 0.045 * Math.sin(a), top * 0.55, pz + 0.045 * Math.cos(a)),
        [0.097 * size, top * 0.36, 0.12 * size],
        f.light,
        [0, a * sign, 0],
        2,
      );
      if (!spire) k.box(pos(px, top + 0.39, pz), [0.4 * size, 0.52, 0.46 * size], ivory, [0, a * sign, 0]);
    }
    if (spire) {
      part(top + 1.23 * size, 0.05, 2.13 * size, f.roof, 1.36);
      part(top + 0.61 * size, 1.05, 0.13, gold, 1.14);
      part(top + 2.35 * size, 0.043, 0.66, gold, 0.12);
      k.ball(at(top + 2.75 * size), [0.16, 0.19, 0.16], f.light, 0, 2);
    }
  };
  spire(1.05, -0.65, 1.25, 4.92, false);
  spire(2.58, 0.75, 0.66, 3.25, true);
  spire(0.17, -2.63, 0.69, 3.84, true);
  spire(-1.72, -1.69, 0.55, 2.16, false);
  for (let j = 0; j < 7; j++) {
    k.box(
      pos(0.9, 0.06 + j * 0.144, 0.56 + (6 - j) * 0.28),
      [1.53, 0.22 + j * 0.21, 0.33],
      j % 2 ? "#838caa" : "#b9bbcc",
    );
  }
  for (const i of [-1, 1]) {
    const x = 1.05 + 1.05 * i;
    k.bar(pos(x, 4.98, -0.7), pos(x, 6.42, -0.7), 0.063, gold, 0.08);
    k.box(pos(x + 0.4, 6.13, -0.7), [0.85, 0.51, 0.08], f.roof);
    k.box(pos(x + 0.33, 6.13, -0.64), [0.19, 0.19, 0.04], f.light, [0, 0, 0.785], 2);
  }
  for (const [x, z, s] of [
    [-2.95, 0.36, 0.95],
    [1.84, 2.3, 0.97],
    [2.12, -2.33, 1.23],
    [-1.88, 2.51, 0.61],
    [-1.15, -2.85, 0.84],
  ]) {
    k.cyl(pos(x, 0.53 * s, z), 0.11, 0.98 * s, "#713c52", 0.18, 7);
    for (let j = 0; j < 3; j++)
      k.cyl(
        pos(x, (0.93 + j * 0.46) * s, z),
        0.03,
        s,
        j === 2 ? f.leaf : j ? f.grass : f.roof,
        (0.72 - j * 0.12) * s,
        7,
      );
  }
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4,
      s = 0.15 + r() * 0.39;
    k.ball(
      pos(3.55 * Math.cos(a), s * 0.55, 3.55 * Math.sin(a)),
      [s, s * 0.75, s * 0.82],
      i % 2 ? f.leaf : f.grass,
      0,
    );
  }
  // Pedestal for the player's equipped avatar.
  k.cyl(pos(-0.36, 0.18, 2.27), 0.89, 0.26, f.base, 0.95, 14);
  k.cyl(pos(-0.36, 0.31, 2.27), 0.87, 0.043, f.light, 0.88, 14, 2);
  k.cyl(pos(-0.36, 0.35, 2.27), 0.78, 0.05, slate, 0.81, 14);
  k.ring(pos(1.05, 5.37, -0.65), 0.74, 0.043, f.light, flat, 2);
  k.cyl(pos(1.05, 5.42, -0.65), 0.56, 0.64, f.base, 0.86, 8);
  k.cyl(pos(1.05, 5.76, -0.65), 0.55, 0.09, gold, 0.62, 8);
  const group = k.finish();
  halo(group, pos(1.05, 6.86, -0.65), 4.8, 4.8, f.light, 0.64);
  halo(group, [0, -2.5, 0], 6.1, 5.4, f.light, 0.42);
  return group;
}

export function shard(color: string) {
  const k = new Kit();
  k.cyl([0, 0.49, 0], 0.02, 1.11, color, 0.61, 6, 2);
  k.cyl([0, -0.52, 0], 0.61, 0.91, "#b3edff", 0.015, 6);
  k.ring([0, -0.06, 0], 0.615, 0.035, gold, flat);
  const group = k.finish();
  halo(group, [0, 0, 0.36], 3, 3, color, 0.86);
  return group;
}
export function horizon() {
  const rand = seed(12345),
    k = new Kit();
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4,
      d = 21 + rand() * 43,
      x = Math.sin(a) * d,
      z = Math.cos(a) * d;
    const y = -13 + rand() * 14,
      s = 1 + rand() * 4;
    k.cyl([x, y - 1.6 * s, z], s, 3 * s, "#343360", 0.08, 7);
    k.cyl([x, y, z], s, 0.29 * s, "#7088aa", s * 0.96, 7);
    for (let m = -1; m <= 1; m++)
      k.cyl(
        [x + 0.43 * m * s, y + 0.43 * s, z],
        0.05,
        s * (1.4 - Math.abs(m) * 0.65),
        m ? "#456597" : "#546a9a",
        0.51 * s,
        5,
      );
    if (i % 4 === 0) {
      k.cyl([x, y + s, z], s * 0.21, s * 2.2, "#a6a4c7", s * 0.31, 8);
      k.cyl([x, y + s * 2.53, z], 0.03, s * 0.9, "#806499", s * 0.34, 8);
    }
  }
  const g = k.finish();
  const stars = [];
  for (let i = 0; i < 1900; i++) {
    const a = rand() * 6.28,
      lat = rand() * 1.6 - 0.18;
    stars.push(140 * Math.cos(a) * Math.cos(lat), 140 * Math.sin(lat), 140 * Math.sin(a) * Math.cos(lat));
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(stars, 3));
  g.add(
    new T.Points(
      geo,
      new T.PointsMaterial({ color: "#fefbff", size: 0.23, transparent: true, opacity: 0.88, fog: false }),
    ),
  );
  return g;
}
export function heavens() {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 dir;
 void main(){
   vec3 d=normalize(dir);float h=d.y+.246;
   vec3 base=mix(vec3(.085,.14,.39),vec3(.006,.009,.071),smoothstep(.0,.63,h));
   base=mix(base,vec3(.37,.16,.51),.52*exp(-abs(h)*8.));
   base=mix(base,vec3(.038,.054,.21),smoothstep(.02,.62,-h));
   base+=vec3(.59,.174,.075)*pow(max(0.,dot(d,normalize(vec3(.65,-.16,-1.)))),12.);
   base+=vec3(.026,.13,.24)*pow(max(0.,dot(d,normalize(vec3(-.69,.09,-1.)))),8.);
   gl_FragColor=vec4(base,1.);
   #include <colorspace_fragment>
 }`,
  });
  return new T.Mesh(new T.SphereGeometry(195, 48, 32), mat);
}
