import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { Kit, dispose, seed, type XYZ } from "../academy/kit";
import type { LightCycle } from "./lightCycle";

const tau = Math.PI * 2;
const polar = (a: number, r: number, y: number): XYZ => [r * Math.sin(a), y, r * Math.cos(a)];
const radius = (y: number) => 0.402 * (8.47 - y);

// From the centre out, each bough has a ridge, a scalloped lip and a dark
// underside. The varying snowline follows the ridges to avoid a stack of cones.
function canopy(random: () => number) {
  const vertices: number[] = [],
    colors: number[] = [];
  const tint = new T.Color();
  function face(a: XYZ, b: XYZ, c: XYZ, hex: number, shade: number) {
    vertices.push(...a, ...b, ...c);
    tint.setHex(hex).multiplyScalar(shade);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  for (let level = 0; level < 10; level++) {
    const y = 1.1 + level * 0.731;
    const r = radius(y);
    const length = Math.min(1.46, 8.44 - y);
    const depth = Math.min(1.08, r);
    const apex: XYZ = [0, y + length, 0];
    const rows: XYZ[][] = [];
    const limbs = 22 - level * 2;
    const offset = random() * tau;
    for (let i = 0; i < limbs; i++) {
      const reach = random() * 0.18;
      const dip = random() * 0.23;
      const ice = 0.27 + random() * 0.38;
      for (let j = 0; j < 8; j++) {
        const a = offset + ((i + j / 8) * tau) / limbs;
        const lobe = Math.sin((Math.PI * j) / 8);
        const point = [0, 0.45, 0.72, 0.57, 1, 0.65, 0.78, 0.42][j];
        const tip = r - depth * (0.38 * (1 - point) + reach - 0.1);
        const edge = y + length * (0.23 - dip - 0.23 * point + 0.035 * random());
        const from = Math.max(0.02, r - depth);
        const snow = ice * lobe + 0.13 * random();
        const sample = (t: number, lift: number) =>
          polar(a, from + (tip - from) * t, edge + (y + 0.78 * length - edge) * (1 - t) + lift * length);
        rows.push([
          polar(a, from, y + 0.78 * length),
          sample(0.26, 0.03 * lobe),
          sample(0.6 + 0.13 * lobe, 0.06 * lobe),
          sample(0.63 + snow * 0.47, 0.064 * lobe),
          sample(0.65 + snow * 0.47, 0.012 * lobe),
          polar(a, tip, edge),
          polar(a, tip * 0.93, edge - 0.105 * length),
          polar(a, 0, y + 0.12 * length),
        ]);
      }
    }
    const palette = [0x126052, 0x227963, 0xf5fbff, 0xa0ccdf, 0x0b644d, 0x064033, 0x032b2b];
    rows.forEach((v, i) => {
      const w = rows[(i + 1) % rows.length];
      const shade = 0.8 + 0.34 * random();
      face(apex, v[0], w[0], 0x185446, shade);
      palette.forEach((hex, k) => {
        face(v[k], v[k + 1], w[k], hex, shade);
        if (k < palette.length - 1) face(w[k], v[k + 1], w[k + 1], hex, shade);
      });
    });
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function parcels(kit: Kit, random: () => number) {
  const wrappers = ["#9c1539", "#1b758c", "#c83c31", "#386e67", "#ffdbad", "#542d74"];
  for (let i = 0; i < 13; i++) {
    const a = (tau * i) / 13;
    const [x, , z] = polar(a, 1.57 + random() * 0.42, 0);
    const w = 0.44 + random() * 0.29,
      h = 0.32 + random() * 0.42;
    const box = wrappers[i % wrappers.length],
      ribbon = i % wrappers.length === 4 ? "#b81236" : "#ffbc47";
    kit.box([x, h / 2, z], [w, h, w], box);
    kit.box([x, h - 0.055, z], [w + 0.036, 0.11, w + 0.036], box);
    for (const turn of [0, Math.PI / 2]) {
      kit.box([x, h / 2, z], [0.1, h + 0.02, w + 0.045], ribbon, [0, turn, 0], 1);
    }
    for (const sign of [-1, 1]) {
      kit.add(
        new T.TorusGeometry(0.09, 0.022, 4, 10).scale(1.23, 0.64, 1),
        ribbon,
        [x + sign * 0.095, h + 0.077, z],
        [0, 0, sign * 0.5],
        1
      );
    }
  }
}

function crown(kit: Kit) {
  kit.cyl([0, 8.35, 0], 0.045, 0.52, "#ed9a2c", 0.068, 8, 1);
  // A cut gemstone profile with the same silhouette on the other side.
  for (let i = 0; i < 10; i++) {
    const point = (n: number): XYZ => {
      const a = (n * tau) / 10,
        r = n % 2 ? 0.295 : 0.685;
      return [Math.sin(a) * r, Math.cos(a) * r, 0];
    };
    const a = point(i),
      b = point(i + 1);
    const geo = new T.BufferGeometry();
    geo.setAttribute(
      "position",
      new T.Float32BufferAttribute([...b, ...a, 0, 0, 0.24, ...a, ...b, 0, 0, -0.24], 3)
    );
    geo.computeVertexNormals();
    kit.add(geo, i % 2 ? "#ffa926" : "#fff7b2", [0, 8.76, 0], undefined, 2);
  }
}

// Expand each light in camera space. This keeps the glowing filaments and
// their soft halos in one draw, including on phones with small point limits.
function lights(bulbs: XYZ[], cycle: LightCycle) {
  const geo = new T.BufferGeometry();
  const positions: number[] = [],
    offsets: number[] = [],
    phases: number[] = [];
  const corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  bulbs.forEach((point, i) => {
    const topper = i === bulbs.length - 1;
    for (let n = 0; n < 6; n++) {
      positions.push(...point);
      phases.push(i * 2.4, topper ? 1.47 : 0.345);
    }
    offsets.push(...corners);
  });
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(offsets, 2));
  geo.setAttribute("glint", new T.Float32BufferAttribute(phases, 2));
  const time = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { time, daylight: cycle.daylight },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec2 glint;
      uniform float time;
      varying vec2 offset;
      varying float power;
      void main(){
        offset=uv;
        power=.82+.18*cos(glint.x+time*2.35);
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.xy+=uv*glint.y;
        p.z+=.02;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying float power;
      uniform float daylight;
      void main(){
        float r=length(offset);
        float centre=1.-smoothstep(.07,.18,r);
        float glow=pow(max(0.,1.-r),3.)*mix(.94,.56,daylight);
        vec3 color=mix(vec3(1.,.51,.10),vec3(1.,1.,.83),centre);
        gl_FragColor=vec4(color,min(1.,(glow+centre)*power));
      }`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return { mesh, time };
}

function decorate(mobile: boolean, cycle: LightCycle) {
  const random = seed(2027);
  const kit = new Kit();
  const branches = new T.Mesh(
    canopy(random),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
  );
  kit.group.add(branches);
  kit.cyl([0, 0.52, 0], 0.33, 1.04, "#723923", 0.43);
  kit.cyl([0, 0.16, 0], 1.28, 0.32, "#9d123a", 1.24, 32);
  kit.cyl([0, 0.31, 0], 1.32, 0.08, "#fbbc4c", 1.32, 32, 1);
  parcels(kit, random);
  crown(kit);
  const baubles = ["#ed1b35", "#ffad29", "#cd0633", "#ffefbf", "#008da1", "#fa4c2b"];
  for (let tier = 0; tier < 9; tier++) {
    const count = 14 - tier;
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5 * (tier % 2) + 0.18 * random()) * tau) / count;
      const y = 1.06 + tier * 0.731 + (random() - 0.5) * 0.24;
      const r = (0.137 + random() * 0.088) * (1 - tier * 0.042);
      const [x, , z] = polar(a, radius(y) - 0.063, y);
      kit.ball([x, y, z], [r, r, r], baubles[(i + tier * 2) % baubles.length], mobile ? 0 : 1, 1);
      kit.cyl([x, y + r, z], r * 0.25, r * 0.35, "#ffc34a", r * 0.29, 5, 1);
      kit.ball(
        [x + r * 0.86 * Math.sin(a - 0.44), y + r * 0.5, z + r * 0.86 * Math.cos(a - 0.44)],
        [0.028, 0.028, 0.028],
        "#fffac9",
        0,
        2
      );
    }
  }
  const bulbs: XYZ[] = [];
  const path: T.Vector3[] = [];
  const count = mobile ? 144 : 205;
  for (let i = 0; i <= count; i++) {
    // Tighten the turns at the crown while preserving the apparent bulb spacing.
    const u = 1 - Math.pow(1 - i / count, 0.65);
    const a = u * tau * 6.2;
    const y = 1.06 + u * 6.95 + 0.105 * Math.cos(a * 4);
    const point = polar(a, radius(y) + 0.045, y);
    path.push(new T.Vector3(...point));
    bulbs.push(point);
  }
  kit.add(
    new T.TubeGeometry(new T.CatmullRomCurve3(path), count * 2, 0.021, 4),
    "#ffac29",
    [0, 0, 0],
    undefined,
    2
  );
  bulbs.push([0, 8.76, 0]);
  const glow = lights(bulbs, cycle);
  const group = kit.finish();
  group.children.forEach((child) => {
    child.castShadow = false;
  });
  group.add(glow.mesh);
  const paint: T.MeshStandardMaterial[] = [];
  group.children.forEach((child) => {
    if (child instanceof T.Mesh && child.material instanceof T.MeshStandardMaterial)
      paint.push(child.material);
  });
  const shadow = new T.Mesh(
    new T.PlaneGeometry(6.6, 6.6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;
      void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;
      void main(){gl_FragColor=vec4(.04,.08,.18,(1.-smoothstep(.15,.5,length(v)))*.57);}`,
    })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.018;
  group.add(shadow);
  return { group, paint, time: glow.time };
}

export function FestiveFir({ cycle, mobile }: { cycle: LightCycle; mobile: boolean }) {
  const model = useMemo(() => decorate(mobile, cycle), [mobile, cycle]);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  useEffect(() => () => dispose(model.group), [model]);
  useFrame((_, dt) => {
    if (!reduced.matches) model.time.value += Math.min(0.08, dt);
    const night = 1 - cycle.daylight.value;
    for (const mat of model.paint)
      mat.color.setScalar(mat.metalness > 0.3 ? 1.8 + night * 3 : 1 + night * 0.74);
  });
  return <primitive object={model.group} dispose={null} />;
}
