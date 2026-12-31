import * as T from "three";
import { seed, type XYZ } from "../academy/kit";

// A pair of independently hinged wings. The dark margins, pale spots and
// two-tone panels are geometry so the silhouettes also hold up at walking height.
function wings() {
  const points: number[] = [],
    colors: number[] = [];
  const c = new T.Color();
  function tri(a: XYZ, b: XYZ, d: XYZ, color: string) {
    c.set(color);
    for (const p of [a, b, d]) {
      points.push(...p);
      colors.push(c.r, c.g, c.b);
    }
  }
  const ink = "#312038";
  for (const side of [-1, 1]) {
    const root: XYZ = [0, 0, -0.013];
    const rim: XYZ[] = [
      [0.042, 0, -0.076],
      [0.159, 0, -0.117],
      [0.172, 0, -0.089],
      [0.14, 0, -0.021],
      [0.098, 0, 0.011],
      [0.118, 0, 0.047],
      [0.092, 0, 0.09],
      [0.061, 0, 0.11],
      [0.019, 0, 0.058],
    ];
    for (let i = 1; i < rim.length; i++) {
      const at = (p: XYZ, t: number): XYZ => [p[0] * t * side, 0, root[2] + (p[2] - root[2]) * t];
      const a = rim[i - 1],
        b = rim[i];
      const l = at(a, 0.81),
        r = at(b, 0.81),
        u = at(a, 1),
        v = at(b, 1);
      tri(root, l, r, i % 2 ? "#fff1c2" : "#ffba55");
      tri(l, u, v, ink);
      tri(v, r, l, ink);
      const x = (l[0] + u[0] + v[0] + r[0]) * 0.25,
        z = (l[2] + u[2] + v[2] + r[2]) * 0.25;
      for (const dy of [-0.001, 0.001])
        tri([x - 0.005, dy, z], [x + 0.005, dy, z - 0.005], [x + 0.003, dy, z + 0.006], "#fff4cd");
    }
    tri([0, 0, -0.082], [side * 0.012, 0, 0], [0, 0, 0.088], ink);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return g;
}

export function flight(places: XYZ[], time: { value: number }, mobile: boolean) {
  const r = seed(141);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.flightTime = time;
    shader.vertexShader =
      "uniform float flightTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    float phase=float(gl_InstanceID)*4.27;
    float angle=.38+.84*sin(flightTime*24.+phase)+.1*sin(flightTime*40.+phase);
    transformed.x=position.x*cos(angle);
    transformed.y=abs(position.x)*sin(angle);
  `,
      );
  };
  const swarm = new T.InstancedMesh(wings(), material, places.length);
  swarm.frustumCulled = false;
  const hues = ["#fff2c4", "#ff956c", "#ffde67", "#ffbe70", "#f5e9ff"];
  places.forEach((_, i) => swarm.setColorAt(i, new T.Color(hues[i % hues.length])));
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
  const obj = new T.Object3D();
  function fly() {
    const t = time.value;
    places.forEach(([x, y, z], i) => {
      const a = t * 0.72 + i * 3.71;
      obj.position.set(
        x + Math.sin(a) * 1.13,
        y + Math.sin(a * 2.7) * 0.34 + 0.1 * Math.sin(a * 6.8),
        z + 0.85 * Math.sin(2 * a),
      );
      obj.rotation.set(
        0.24 * Math.sin(a * 1.84),
        Math.atan2(-1.13 * Math.cos(a), -1.7 * Math.cos(2 * a)),
        0.41 * Math.cos(a),
        "YXZ",
      );
      obj.scale.setScalar(i % 3 === 0 ? 1.27 : 0.93);
      obj.updateMatrix();
      swarm.setMatrixAt(i, obj.matrix);
    });
    swarm.instanceMatrix.needsUpdate = true;
  }
  fly();
  return { swarm, dust, fly };
}
