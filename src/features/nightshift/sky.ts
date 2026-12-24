import * as T from "three";
import { Kit, random, type V } from "./kit";

export const sunVector = new T.Vector3(0.222, 0.235, -1).normalize();

// View rays keep the horizon stationary through changes in FOV.
export function sunset() {
  const plane = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { sun: { value: sunVector } },
      vertexShader: `
 varying vec3 ray;
 void main(){
 ray=vec3(position.xy / vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.) * mat3(viewMatrix);
 gl_Position=vec4(position.xy,1.,1.);
 }
 `,
      fragmentShader: `
 varying vec3 ray;
 uniform vec3 sun;
 float hash(vec2 p){
 vec3 t=fract(p.xyx*vec3(.1031,.1030,.0973));
 t+=dot(t,t.yzx+33.33);
 return fract((t.x+t.y)*t.z);
 }
 float noise(vec2 p){
 vec2 q=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);
 }
 void main(){
 vec3 d=normalize(ray);

 float r=length(sun-d);
 float y=max(0.,d.y);
 vec3 color=mix(vec3(1.,.696,.45),vec3(.225,.38,.525),smoothstep(0.,.78,pow(y,.7)));
 vec2 p=d.xz/(y+.033)*vec2(.92,1.54);
 float n=noise(p)*.53+noise(p*2.5)*.27+noise(p*5.)*.13+noise(p*12.)*.07;
 float a=smoothstep(.44,.79,n)*smoothstep(.02,.35,y);
 vec3 cloud=mix(vec3(1.,.73,.58),vec3(.32,.355,.415),smoothstep(.50,.82,n));
 color=mix(color,cloud,a*.86);
 color+=vec3(1.,.54,.22)*(.48*exp(-3.*r)+.58*exp(-14.*r));
 color=mix(color,vec3(1.,1.,.926),1.-smoothstep(.033,.036,r));
 gl_FragColor=vec4(color,1.);
 }
 `,
    }),
  );
  plane.frustumCulled = false;
  plane.renderOrder = -100;
  return plane;
}

const rust = 0xb05932,
  steel = 0x343735;
function crane(k: Kit, x: number, z: number, s: number, angle: number) {
  const pos = (u: number, y: number, v = 0): V => [
    x + s * (u * Math.cos(angle) - v * Math.sin(angle)),
    s * y,
    z + s * (v * Math.cos(angle) + u * Math.sin(angle)),
  ];
  const beam = (a: V, b: V, r: number, c = rust) => k.bar(pos(...a), pos(...b), r * s, c, r * s, 5);
  const box = (u: number, y: number, v: number, w: number, h: number, d: number, c: number) =>
    k.box(...pos(u, y, v), w * s, h * s, d * s, c, 0, -angle);
  for (const side of [-1, 1]) {
    const v = side * 1.32;
    for (const i of [-1, 1]) {
      beam([i * 5, 0, v * 2], [i * 0.85, 14, v], 0.52);
      beam([i * 0.85, 14, v], [0, 23, v * 0.48], 0.24);
      beam([0, 22.8, v * 0.48], [i < 0 ? -7 : 16, 15.5, v], 0.072, steel);
    }
    beam([-7, 14, v], [21, 14, v], 0.29);
    beam([-7, 15.5, v], [21, 15.5, v], 0.19);
    for (let i = -7; i < 21; i++) {
      const y = i % 2 ? 14 : 15.5;
      beam([i, y, v], [i + 1, 29.5 - y, v], 0.1);
      if (i % 2) beam([i, 14, v], [i, 14, -v], 0.12);
    }
    beam([11, 14, v * 0.5], [11, 8, v * 0.36], 0.047, steel);
    beam([10, 14, v * 0.5], [11, 8, v * 0.36], 0.047, steel);
  }
  box(-5, 15.8, 0, 4, 3.7, 3.1, steel);
  box(2, 13.6, 0, 2.3, 2.2, 3, 0xd49759);
  box(2.3, 13.85, 0, 2, 1, 3.1, steel);
  box(11, 8, 0, 1, 0.74, 1.45, steel);
  box(11, 7.4, 0, 0.22, 0.8, 0.3, steel);
  box(0, 6, 0, 7, 1, 4, rust);
}

export function skyline() {
  const k = new Kit(),
    rand = random(32);
  crane(k, -5, -30, 1.08, Math.PI + 0.25);
  crane(k, 26, -22, 1.22, Math.PI - 0.1);
  crane(k, -33, 10, 1.42, 1.73);
  crane(k, 12, 42, 1.55, 0.44);
  for (let i = 0; i < 100; i++) {
    const a = rand() * Math.PI * 2,
      r = 50 + rand() * 35,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      h = 2 + rand() ** 2 * 17;
    k.box(x, h / 2, z, rand() * 13 + 3, h, rand() * 8 + 4, 0x52616a);
    if (i % 4 === 0) {
      k.cylinder(x, h + 5, z, 0.86, 11, 0x654338, 0, 10, 0.55);
      for (let j = 0; j < 3; j++) k.cylinder(x, h + 6 + j * 1.7, z, 0.75, 0.77, 0xc3b6a1);
    } else if (i % 5 === 1) k.cylinder(x, h + 1, z, 3, 4, 0x829093);
  }
  for (const side of [-1, 1]) {
    for (let i = -1; i < 2; i++) {
      const x = side * 22,
        z = i * 21;
      k.cylinder(x, 5.8, z, 0.17, 12, steel, 0, 9, 0.108);
      k.box(x, 11.45, z, 1.85, 0.15, 0.16, steel);
      if (i === 1) continue;
      for (const dx of [-0.79, 0.79]) {
        const wire = (j: number): V => [
          x + dx,
          11.65 - 2.05 * Math.sin((Math.PI * j) / 13),
          z + (21 * j) / 13,
        ];
        for (let j = 0; j < 13; j++) k.bar(wire(j), wire(j + 1), 0.025, steel);
      }
    }
  }
  const far = k.mesh(new T.MeshLambertMaterial({ vertexColors: true }));
  far.castShadow = far.receiveShadow = false;
  return far;
}
