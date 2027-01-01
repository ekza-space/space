import * as T from "three";
import { seed, type XYZ } from "../academy/kit";

const { sin, cos, PI, atan2 } = Math;
const tau = PI * 2;
const palette = ["#18ccff", "#ff8c17", "#b687ff", "#ff5883", "#ffd123", "#21edc0", "#ffae25"];

// One shared silhouette. The two pigment weights select the butterfly's
// individual hue and pearl highlights against a dark edge.
function wings() {
  const points: number[] = [], paint: number[] = [];
  function tri(a: XYZ, b: XYZ, c: XYZ, hue = 0, pearl = 0) {
    for (const p of [a, b, c]) {
      points.push(...p);
      paint.push(hue, pearl);
    }
  }
  const rim = [
    [.046, -.087], [.15, -.135], [.18, -.126], [.186, -.092], [.163, -.04],
    [.114, .008], [.136, .049], [.111, .078], [.104, .122], [.079, .095],
    [.052, .106], [.016, .061],
  ];
  for (const side of [-1, 1]) {
    const root: XYZ = [0, 0, -.013];
    const point = (index: number, scale: number): XYZ => {
      const [x, z] = rim[index];
      return [side * x * scale, 0, root[2] + (z - root[2]) * scale];
    };
    for (let i = 1; i < rim.length; i++) {
      const edge = i === 8 || i === 9 ? .68 : .81;
      const a = point(i - 1, 1), b = point(i, 1);
      const l = point(i - 1, edge), r = point(i, edge);
      tri(root, l, r, i % 2 ? .98 : .72, i === 1 || i === 6 ? .36 : .04);
      tri(l, a, b);
      tri(b, r, l);
      // Thread a row of ivory spots through the border, on both faces.
      const x = (l[0] + a[0] + b[0] + r[0]) * .25, z = (l[2] + a[2] + b[2] + r[2]) * .25;
      for (const y of [-.001, .001])
        tri([x - .006, y, z], [x + .005, y, z - .007], [x + .004, y, z + .007], 0, 1);
    }
    tri([0, 0, -.067], [side * .014, .012, -.021], [0, 0, .084]);
    tri([0, 0, -.044], [side * .026, .019, -.1], [side * .005, 0, -.044]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("pigment", new T.Float32BufferAttribute(paint, 2));
  return geometry;
}

type Flower = { at: XYZ; size: XYZ; angle: number };
export type FlowerBed = [x: number, z: number];

// Match the daisy's raised centre after the stem has been scaled and turned.
// Use only blooms which survived snow cover and mobile thinning.
type Bloom = [x: number, y: number, z: number, windPhase: number, gustPhase: number];

function nectar({ at: [x, y, z], size: [s], angle }: Flower): Bloom {
  return [
    x + s * (.04 * cos(angle) + .09 * sin(angle)),
    y + .562 * s + .044,
    z + s * (.09 * cos(angle) - .04 * sin(angle)),
    x * .85 + z * .65, z * 2,
  ];
}

function route([x, z]: FlowerBed, blooms: Bloom[], random: () => number) {
  const phase = random() * tau;
  const stops: Bloom[] = [];
  // Pick three high blooms around this patch once, outside the render loop.
  for (let i = 0; i < 3; i++) {
    const angle = phase + i * tau / 3;
    const px = x + cos(angle), pz = z + sin(angle);
    let best = Infinity, stop: Bloom | undefined;
    for (const bloom of blooms) {
      // Sparse bridges can lose most flowers on mobile. Skip the patch
      // rather than flying across an empty gap to a neighbouring island.
      if ((bloom[0] - x) ** 2 + (bloom[2] - z) ** 2 > 2.25 ** 2) continue;
      const score = (bloom[0] - px) ** 2 + (bloom[2] - pz) ** 2 - bloom[1] * .6;
      if (score >= best || stops.includes(bloom)) continue;
      best = score;
      stop = bloom;
    }
    if (stop) stops.push(stop);
  }
  return {
    stops, phase, seconds: 2.45 + random() * 1.65, offset: random() * 3,
    height: .9 + random() * .72, bend: .32 + random() * .36,
    beat: 18 + random() * 10, size: 1.14 + random() * .46,
  };
}

function heading(a: Bloom, b: Bloom, bend: number) {
  return atan2(a[0] - b[0], a[2] - b[2]) + atan2(bend, 1);
}

// Follow a bowed arc. Turn in place between legs using the shorter angle.
// Sampling absolute meadow time keeps movement independent of the frame rate.
function pose(obj: T.Object3D, path: ReturnType<typeof route>, time: number) {
  const { stops, phase, seconds, offset, height, bend, beat, size } = path;
  const step = time / seconds + offset;
  const leg = Math.floor(step), local = step - leg;
  const a = stops[leg % 3], b = stops[(leg + 1) % 3], next = stops[(leg + 2) % 3];
  const travel = .86;
  const u = T.MathUtils.smoothstep(local, 0, travel);
  const arc = sin(PI * u);
  const lift = arc * (1.65 - .65 * arc);
  const curve = bend + .09 * arc * sin(time * 1.7 + phase);
  const sway = arc * curve;
  const dx = b[0] - a[0], dz = b[2] - a[2];
  obj.position.set(
    a[0] + dx * u + dz * sway,
    a[1] + (b[1] - a[1]) * u + lift * (height + .105 * sin(7 * time + phase) + .055 * sin(11 * time)),
    a[2] + dz * u - dx * sway,
  );
  // Follow the same breeze as the stem shader while perched. The wind
  // contribution fades out before switching the nearest stem at mid-flight.
  const stem = u < .5 ? a : b;
  const wave = sin(1.72 * time + stem[3]);
  const flex = .562 * .125 * (1 - arc);
  obj.position.x += flex * (wave + .5 * sin(2.66 * time + stem[4]));
  obj.position.z += flex * .46 * wave;
  let yaw = heading(a, b, PI * curve * cos(PI * u));
  if (local > travel) {
    const turn = heading(b, next, PI * bend) - yaw;
    yaw += atan2(sin(turn), cos(turn)) * T.MathUtils.smoothstep(local, travel, 1);
  }
  obj.rotation.set(.26 * sin(tau * u) + .08, yaw, -.46 * lift, "YXZ");
  obj.scale.setScalar(size);
  obj.updateMatrix();
  const flap = sin(time * beat + phase + .6 * sin(5 * time));
  return T.MathUtils.lerp(.81 + .19 * sin(4 * time + phase), .48 + .8 * flap, Math.min(1, lift * 4));
}

export function flight(beds: FlowerBed[], flowers: Flower[], time: { value: number }, mobile: boolean) {
  const random = seed(459);
  const blooms = flowers.map(nectar);
  const paths = beds.map(bed => route(bed, blooms, random)).filter(p => p.stops.length === 3);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute float fold; attribute vec2 pigment;\n" + shader.vertexShader
      .replace("#include <color_vertex>", `
        #include <color_vertex>
        vColor.rgb = vec3(.014,.01,.046) + pigment.x * vColor.rgb + pigment.y * vec3(1.,.96,.79);
      `)
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        if (abs(position.x) > .027) {
          transformed.x = position.x*cos(fold);
          transformed.y += abs(position.x)*sin(fold);
        }
      `);
  };
  const geometry = wings();
  const fold = new T.InstancedBufferAttribute(new Float32Array(paths.length), 1).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("fold", fold);
  const swarm = new T.InstancedMesh(geometry, material, paths.length);
  swarm.frustumCulled = false;
  swarm.instanceMatrix.setUsage(T.DynamicDrawUsage);
  paths.forEach((_, i) => swarm.setColorAt(i, new T.Color(palette[i % palette.length])));
  const obj = new T.Object3D();
  function fly() {
    for (let i = 0; i < paths.length; i++) {
      fold.setX(i, pose(obj, paths[i], time.value));
      swarm.setMatrixAt(i, obj.matrix);
    }
    fold.needsUpdate = true;
    swarm.instanceMatrix.needsUpdate = true;
  }
  fly();
  const r = seed(141);
  const motes = new T.BufferGeometry();
  const dots: number[] = [];
  for (let i = 0; i < (mobile ? 152 : 372); i++) {
    const a = r() * Math.PI * 2,
      t = r() * 17;
    dots.push(
      i % 3 ? t * Math.cos(a) : r() * 12 - 6,
      0.5 + r() ** 2 * 5.7,
      i % 3 ? t * Math.sin(a) : 10 + r() * 13,
    );
  }
  motes.setAttribute("position", new T.Float32BufferAttribute(dots, 3));
  const dust = new T.Points(
    motes,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { t: time },
      vertexShader: `
    uniform float t; varying float alpha;
    void main(){
      vec3 p=position;
      float k=position.x*5.+position.y;
      p.x+=sin(t*.38+k)*.62;
      p.y+=sin(t*.76+k)*.34;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(54./max(1.,-mv.z),1.,12.);
      alpha=(.5+.47*sin(k+t*1.52))*(1.-smoothstep(17.,32.,-mv.z));
    }`,
      fragmentShader: `
    varying float alpha;
    void main(){
      float d=distance(gl_PointCoord,vec2(.5));
      gl_FragColor=vec4(1.,.82,.38,alpha*(1.-smoothstep(.06,.5,d)));
    }`,
    }),
  );
  return { swarm, dust, fly };
}
