import * as T from "three";
import { Kit, seed, halo, type XYZ } from "./kit";

const gold = "#e9b05c",
  dark = "#20182a",
  oak = "#874331",
  honey = "#c57945",
  petrol = "#10444e",
  lamp = "#fff0b7";
const flat: XYZ = [-Math.PI / 2, 0, 0];
const choose = (arr: string[], r: () => number) => arr[Math.floor(arr.length * r())];

function sky(k: Kit, music: boolean) {
  const skydome = new T.Mesh(
    new T.SphereGeometry(68, 64, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
    void main(){
      vec3 p=normalize(v);
      float y=p.y+.15;
      vec3 col=mix(vec3(.96,.41,.28),vec3(.39,.23,.55),smoothstep(.0,.19,y));
      col=mix(col,vec3(.075,.16,.38),smoothstep(.13,.33,y));
      col=mix(col,vec3(.008,.015,.07),smoothstep(.21,.57,y));
      float ribbon=sin(9.*p.x+sin(p.z*7.))*.038+sin(p.z*4.)*.06;
      col+=vec3(.03,.24,.31)*exp(-9.*abs(y-.24-ribbon));
      gl_FragColor=vec4(col,1.);
    }`,
    }),
  );
  skydome.renderOrder = -10;
  k.group.add(skydome);
  const r = seed(37465);
  const stars = new Float32Array(3200 * 3);
  for (let i = 0; i < stars.length; i += 3) {
    const theta = r() * 6.28,
      a = r() * 1.7 - 0.16;
    stars[i] = 60 * Math.cos(a) * Math.sin(theta);
    stars[i + 1] = 60 * Math.sin(a);
    stars[i + 2] = 60 * Math.cos(a) * Math.cos(theta);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(stars, 3));
  k.group.add(
    new T.Points(
      geo,
      new T.PointsMaterial({
        color: "#fff8da",
        size: 0.076,
        transparent: true,
        opacity: 0.83,
        toneMapped: false,
      }),
    ),
  );
  const planet = new T.Group();
  if (music) planet.position.set(-16, 2.1, -3);
  else planet.position.set(9.22, 4.45, -14);
  planet.rotation.z = 0.33;
  const sphere = new T.Mesh(
    new T.SphereGeometry(2.31, 64, 36),
    new T.ShaderMaterial({
      vertexShader: `varying vec3 n; varying float lat;void main(){lat=position.y;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 n;varying float lat;void main(){
      float f=clamp(dot(n,normalize(vec3(-.85,.61,.32)))*.58+.46,0.,1.);
      float stripe=sin(lat*9.+.5*sin(lat*6.))*.06+sin(lat*24.+sin(lat*12.))*.035;
      vec3 c=mix(vec3(.19,.10,.39),vec3(1.,.51,.34),f);
      c=mix(c,vec3(1.,.95,.68),smoothstep(.55,1.,f+stripe));
      c+=pow(1.-max(0.,n.z),3.)*vec3(.54,.31,.27);
      gl_FragColor=vec4(c,1.);}`,
    }),
  );
  planet.add(sphere);
  for (const [inner, outer, opacity] of [
    [2.74, 2.93, 0.62],
    [3.04, 3.8, 0.8],
    [3.89, 4.1, 0.38],
    [4.28, 4.32, 0.93],
  ]) {
    const ring = new T.Mesh(
      new T.RingGeometry(inner, outer, 120),
      new T.MeshBasicMaterial({
        color: "#fff1ca",
        transparent: true,
        opacity,
        side: T.DoubleSide,
        toneMapped: false,
      }),
    );
    ring.rotation.x = 1.37;
    planet.add(ring);
  }
  k.group.add(planet);
  halo(k.group, planet.position.toArray(), 8.7, 8.7, "#ff935e", 0.38);
  for (let i = 0; i < 100; i++) {
    const a = (6.28 * i) / 100,
      d = 13 + r() * 7;
    const h = r() * 2.9 + 1.6;
    k.cyl(
      [d * Math.cos(a), -2, d * Math.sin(a)],
      0.05,
      h * 1.6,
      choose(["#493f7f", "#433872", "#282857", "#293666"], r),
      r() * 3 + 1,
      6,
      0,
      [0.1, r(), 0.18],
    );
  }
}

function books(k: Kit, x: number, y: number, z: number, width: number, r: () => number) {
  const colors = ["#407874", "#cb6044", "#45557a", "#7f3742", "#196268", "#b9824b", "#664271"];
  for (let offset = 0; offset < width - 0.09; ) {
    const w = 0.05 + r() * 0.053,
      h = 0.18 + r() * 0.185;
    k.box([x + offset, y + h / 2, z], [w - 0.005, h, 0.17], choose(colors, r));
    k.box([x + offset, y + h * 0.78, z + 0.09], [w * 0.83, 0.009, 0.008], gold);
    offset += w;
  }
}
function plant(k: Kit, x: number, z: number, scale: number, r: () => number) {
  k.cyl([x, 0.23 * scale, z], 0.26 * scale, 0.46 * scale, "#a25032", 0.18 * scale, 10);
  k.cyl([x, 0.447 * scale, z], 0.275 * scale, 0.058 * scale, honey, 0.275 * scale, 10);
  k.cyl([x, 0.48 * scale, z], 0.24 * scale, 0.01, "#442032");
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39,
      b = 0.2 + r() * 1.1,
      len = (0.48 + r() * 0.41) * scale;
    const g = new T.OctahedronGeometry(1).scale(0.103 * scale, len / 2, 0.045 * scale).translate(0, len / 2, 0);
    g.rotateX(b).rotateY(a);
    k.add(g, choose(["#36825c", "#639352", "#216c61", "#58a472", "#4d9b7d"], r), [x, 0.45 * scale, z]);
  }
  halo(k.group, [x, 0.012, z], 1.3, 1, "#170d1d", 0.9, true);
}
function pendant(k: Kit, x: number, y: number, z: number) {
  k.bar([x, y, z], [x, 6.6, z], 0.014, gold);
  k.cyl([x, y + 0.12, z], 0.058, 0.16, dark, 0.058, 12);
  k.cyl([x, y + 0.01, z], 0.09, 0.12, gold, 0.17, 12, 1);
  k.ball([x, y - 0.13, z], [0.145, 0.2, 0.145], lamp, 2, 2);
  k.ring([x, y - 0.095, z], 0.234, 0.014, gold, flat);
  k.cyl([x, y - 0.32, z], 0.075, 0.07, gold, 0.016, 8, 1);
  halo(k.group, [x, y - 0.11, z + 0.06], 1.4, 1.4, "#ff9b37", 0.53);
}

export function hall(music: boolean, chess = false,gallery=false) {
  const k = new Kit(),
    r = seed(6236);
  sky(k, music);
  // Walnut parquet, treads, concentric brass inlays.
  k.box([0, -0.17, 0], [16, 0.3, 16], dark);
  for (let i = 0; i < 54; i++) {
    for (let j = 0; j < 6; j++) {
      k.box(
        [-8.2 + j * 3 + (i % 3) * 0.95, -0.045, -7.8 + i * 0.3],
        [2.99, 0.09, 0.296],
        choose(["#83432f", "#854631", "#8d4932", "#794033", "#8f4b39"], r),
      );
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const angle = (Math.PI * i) / 7;
      const x = side * 6.9 * Math.sin(angle),
        z = -5.15 * Math.cos(angle) + 0.35;
      if (!i && !music) continue;
      k.cyl([x, 3.2, z], 0.134, 6.4, dark, 0.185, 10);
      k.cyl([x, 0.47, z], 0.258, 0.94, oak, 0.265, 10);
      for (const h of [0.14, 0.88, 1.05, 4.42, 4.55]) k.cyl([x, h, z], 0.2, 0.054, gold, 0.21, 10, 1);
      k.cyl([x * 0.97, 3, z * 0.97], 0.025, 4, gold, 0.025, 8, 1);
      const next = angle + Math.PI / 7;
      const nx = side * 6.9 * Math.sin(next),
        nz = -5.15 * Math.cos(next) + 0.35;
      for (const h of [0.52, 0.82, 4.55, 4.79]) k.bar([x, h, z], [nx, h, nz], 0.052, h === 0.82 ? gold : oak);
      k.bar([x, 0.8, z], [(x + nx) / 2, 4.52, (z + nz) / 2], 0.013, "#cd935c");
      for (let j = 0; j < 8; j++) {
        const f = j / 8;
        k.cyl([x + (nx - x) * f, 0.36, z + (nz - z) * f], 0.024, 0.74, oak);
      }
    }
  }
  for (const h of [4.85, 5.4, 6.2]) k.ring([0, h, 0], 5.64, 0.18, oak, flat);
  k.cyl([0, 5.67, 0], 8, 0.6, dark, 8, 32);
  for (let i = 0; i < 24; i++) {
    const a = (6.283 * i) / 24;
    k.bar([0, 4.74, 0], [6.5 * Math.cos(a), 5.25, 6.5 * Math.sin(a)], 0.07, honey);
  }
  k.cyl([0, 4.64, 0], 0.74, 0.07, "#ffcf88", 0.74, 32, 2);
  k.ring([0, 4.61, 0], 0.77, 0.035, gold, flat);
  for (const side of [-1, 1]) {
    const x = side * 3.48;
    const z = music ? -3.4 : -2.54;
    k.box([x, 2.35, z], [0.27, 4.7, 0.34], oak);
    for (const dx of [-0.106, 0, 0.106])
      k.box([x + dx, 2.26, z + 0.18], [0.022, 4.6, 0.02], dx === 0 ? honey : gold);
    for (const h of [0.23, 0.96, 1.1, 3.82, 4.09]) {
      k.box([x, h, z], [0.41, 0.11, 0.44], honey);
      k.box([x, h + 0.07, z], [0.435, 0.03, 0.46], gold);
    }
    const bx = side * 4.64;
    k.box([bx, 0.535, z - 0.01], [1.97, 1.07, 0.42], dark);
    for (const h of [0.1, 0.56, 1.02]) {
      k.box([bx, h, z + 0.19], [2.06, 0.074, 0.45], oak);
      k.box([bx, h + 0.04, z + 0.41], [2.065, 0.024, 0.021], honey);
      if (h < 1) books(k, bx - 0.93, h + 0.04, z + 0.257, 1.89, r);
    }
    pendant(k, side * 3.46, 2.93, z + 0.52);
    pendant(k, side * 5, 3.55, z + 0.44);
    plant(k, side * 3.94, z + 1.09, 1.3, r);
    plant(k, side * 5.36, z + 0.94, 0.88, r);
  }
  if (music) {
    if (!chess) for (let i = gallery?2:0; i < (gallery?5:6); i++)
      pendant(k, Math.sin(i * 1.047) * 3.2, 2.83 + 0.44 * (i % 2), Math.cos(i * 1.047) * 3.23);
    k.cyl([0, 0.007, 0], 2.65, 0.011, petrol, 2.65, 64);
    for (const rad of [2.28, 2.35, 2.58]) k.ring([0, 0.017, 0], rad, 0.012, gold, flat);
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30;
      k.box([2.47 * Math.cos(a), 0.019, 2.47 * Math.sin(a)], [0.081, 0.002, 0.081], honey, [0, 0.785 - a, 0]);
    }
    halo(k.group, [0, 0.024, 0.12], 3.7, 4.8, "#100c20", 0.93, true);
  } else {
    // Proscenium, chalk rail and lectern.
    k.box([0, 1.82, -2.36], [6.58, 3.69, 0.24], "#291d31");
    for (let i = -16; i < 17; i++)
      k.box([i * 0.2, 1.67, -2.21], [0.183, 3.55, 0.14], i % 2 ? "#693733" : "#7d4333");
    for (const h of [0.17, 0.32, 3.56, 3.76]) {
      k.box([0, h, -2.18], [6.7, 0.145, 0.29], oak);
      k.box([0, h + 0.075, -2.02], [6.66, 0.018, 0.036], gold);
    }
    k.box([0, 2.05, -2.052], [5.98, 2.739, 0.174], dark);
    k.box([0, 2.05, -1.952], [5.91, 2.67, 0.07], honey);
    k.box([0, 2.05, -1.911], [5.78, 2.54, 0.022], gold);
    k.box([0, 0.766, -1.854], [6, 0.086, 0.291], oak);
    k.box([0, 0.815, -1.73], [5.99, 0.022, 0.03], gold);
    k.box([1.98, 0.855, -1.81], [0.26, 0.078, 0.115], "#c48f58");
    k.box([1.98, 0.829, -1.81], [0.258, 0.042, 0.113], dark);
    ["#fffdf2", "#78ebdd", "#ffb052"].forEach((c, i) =>
      k.bar([1.41 + i * 0.14, 0.83, -1.783], [1.51 + i * 0.14, 0.83, -1.78], 0.017, c),
    );
    for (const x of [-1.77, 0, 1.77]) {
      k.bar([x, 3.62, -2.1], [x, 3.62, -1.71], 0.04, dark);
      k.box([x, 3.57, -1.69], [1.31, 0.1, 0.18], "#392733");
      k.box([x, 3.523, -1.63], [1.25, 0.04, 0.113], "#ffe4a8", undefined, 2);
      halo(k.group, [x, 3.49, -1.61], 1.81, 0.32, "#ffac44", 0.48);
    }
    k.box([0, 0.022, -0.774], [6.6, 0.04, 2.21], "#255351");
    for (const z of [-1.69, -1.63, 0.19, 0.25]) k.box([0, 0.046, z], [6.41, 0.004, 0.021], gold);
    for (let row = 0; row < 3; row++)
      for (const s of [-1, 1]) {
        const x = s * 2.33,
          z = 2.11 + row * 1.58;
        k.box([x, 0.575, z], [3.46, 0.136, 0.647], oak);
        k.box([x, 0.653, z], [3.48, 0.044, 0.66], honey);
        k.box([x, 0.546, z + 0.33], [3.48, 0.023, 0.013], gold);
        k.box([x, 0.255, z], [3.33, 0.5, 0.21], dark);
        for (let j = 0; j < 4; j++) {
          const cx = s * (1.021 + j * 0.86);
          k.box([cx, 0.58, z + 0.71], [0.72, 0.52, 0.174], oak, [-0.16, 0, 0]);
          k.box([cx, 0.612, z + 0.74], [0.64, 0.439, 0.158], petrol, [-0.16, 0, 0]);
          k.box([cx, 0.859, z + 0.76], [0.733, 0.047, 0.186], honey);
          k.box([cx, 0.337, z + 0.566], [0.701, 0.14, 0.39], petrol);
        }
        k.box([x - s * 0.96, 0.697, z], [0.434, 0.04, 0.29], "#ead4a6", [0, s * 0.14, 0]);
        k.box([x - s * 0.96, 0.725, z], [0.46, 0.025, 0.303], s > 0 ? petrol : "#973638", [0, s * 0.14, 0]);
      }
  }
  return k.finish();
}
