import { useRef, useLayoutEffect } from "react";
import * as T from "three";
import { batch, useMotion, useShape, type Parts } from "./exhibitGeometry";

const visitors = [
  { outfit: "pilot", color: "#ffa321" },
  { outfit: "cat", color: "#af78ff" },
  { outfit: "mage", color: "#ec2c68" },
  { outfit: "robot", color: "#62d9ff" },
  { outfit: "headphones", color: "#46efbd" },
] as const;
type Visitor = (typeof visitors)[number];
const tau = 2 * Math.PI;
const night = "#101634";
const pearl = "#f8eeff";
const orb = (radius: number, x: number, y: number, z: number) =>
  new T.SphereGeometry(radius, 12, 8).translate(x, y, z);

function visitor({ outfit, color }: Visitor) {
  const parts: Parts = [
    [new T.CapsuleGeometry(0.133, 0.095, 3, 10).translate(0, -0.076, 0), color],
    [orb(0.213, 0, 0.191, 0), color],
    [orb(1, 0, 0, 0).scale(0.184, 0.125, 0.129).translate(0, 0.201, 0.094), night],
    [new T.OctahedronGeometry(0.056).translate(0, -0.046, 0.129), pearl],
  ];
  for (const s of [-1, 1]) {
    parts.push(
      [new T.CapsuleGeometry(0.061, 0.115, 3, 8).rotateZ(0.27 * s).translate(0.091 * s, -0.257, 0), night],
      [orb(0.072, s * 0.106, -0.326, 0.024), color],
      [new T.CapsuleGeometry(0.056, 0.16, 3, 8).rotateZ(s * 1.04).translate(s * 0.183, -0.06, 0), color],
      [orb(0.062, s * 0.28, -0.11, 0.008), pearl],
      [
        orb(1, 0, 0, 0)
          .scale(0.023, 0.037, 0.021)
          .translate(s * 0.062, 0.204, 0.213),
        "#b7ffff",
      ]
    );
    if (outfit === "cat") {
      parts.push([
        new T.ConeGeometry(0.099, 0.205, 5).rotateZ(-s * 0.34).translate(0.141 * s, 0.361, 0),
        color,
      ]);
    }
    if (outfit === "headphones" || outfit === "pilot") {
      parts.push([
        new T.CylinderGeometry(0.098, 0.098, 0.064, 14)
          .rotateZ(Math.PI / 2)
          .translate(s * 0.206, 0.162, 0.003),
        pearl,
      ]);
    }
  }
  switch (outfit) {
    case "headphones":
      parts.push([new T.TorusGeometry(0.221, 0.022, 6, 20, Math.PI).translate(0, 0.166, 0), night]);
      break;
    case "mage":
      parts.push(
        [new T.ConeGeometry(0.213, 0.293, 12).rotateZ(-0.43).translate(0.069, 0.459, -0.02), color],
        [new T.TorusGeometry(0.206, 0.023, 6, 20).rotateX(Math.PI / 2).translate(0, 0.321, 0), "#ffce60"]
      );
      break;
    case "robot":
      parts.push(
        [new T.CylinderGeometry(0.012, 0.012, 0.14, 6).translate(0, 0.434, 0), night],
        [orb(0.046, 0, 0.524, 0), "#ff5b73"]
      );
      break;
    case "pilot":
      parts.push([
        new T.TorusGeometry(0.214, 0.057, 8, 24).rotateX(Math.PI / 2).translate(0, -0.17, 0),
        pearl,
      ]);
      break;
  }
  return batch(parts);
}

function Guest({ outfit }: { outfit: Visitor }) {
  const figure = useShape(() => visitor(outfit));
  return (
    <mesh geometry={figure} rotation-y={-0.21}>
      <meshStandardMaterial vertexColors metalness={0.11} roughness={0.36} />
    </mesh>
  );
}

// Shade a small world directly on a rotating sphere. Sample in local 3D
// coordinates so there is no seam where its longitudes meet.
const globeVertex = `
  varying vec3 local;
  varying vec3 viewNormal;
  void main(){
    local=position;
    viewNormal=normalMatrix * normal;
    gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;
const globeFragment = `
  varying vec3 local;
  varying vec3 viewNormal;
  void main(){
    vec3 n=normalize(viewNormal),p=normalize(local);
    float rock=sin(p.x*7.+2.*p.y)*cos(p.y*5.-3.*p.z)+.49*sin(11.*p.z+p.x*4.);
    rock+=.19*sin(18.*p.y-9.*p.z)*cos(p.x*14.)+.075*sin(p.x*47.+p.y*27.);
    float shore=smoothstep(.15,.19,rock);
    vec3 base=mix(vec3(.085,.18,.64),vec3(.11,.82,.74),shore);
    float lon=atan(p.x,p.z+.00001)*3.1831;
    float lat=asin(clamp(p.y,-1.,1.))*3.1831;
    vec2 cell=abs(fract(vec2(lon,lat)+.5)-.5);
    float line=1.-smoothstep(.006,.041,min(cell.x,cell.y));
    float light=dot(n,normalize(vec3(-.6,.65,.36)));
    base*=.69+.38*light;
    base+=.14*line + vec3(.32,.68,.94)*pow(1.-abs(n.z),2.);
    gl_FragColor=vec4(base,1.);
  }`;

function skyway() {
  const parts: Parts = [];
  for (const [i, { color }] of visitors.entries()) {
    const arc = tau / visitors.length;
    const a = arc * i + Math.PI / 2;
    parts.push([new T.TorusGeometry(1.25, 0.016, 6, 26, arc - 0.29).rotateZ(a + 0.145), color]);
    for (let j = 0; j < 3; j++) {
      const b = a + arc * 0.5 + 0.09 * (j - 1);
      const beacon = new T.OctahedronGeometry(j === 1 ? 0.061 : 0.027).rotateZ(b);
      parts.push([beacon.translate(Math.cos(b) * 1.25, Math.sin(b) * 1.25, 0), pearl]);
    }
  }
  return batch(parts);
}

function pose(group: T.Group, t: number) {
  group.children.forEach((figure, i) => {
    const a = Math.PI / 2 + (tau * i) / visitors.length + t * 0.12;
    const r = 1.255 + 0.04 * Math.sin(i + 1.63 * t);
    figure.position.set(r * Math.cos(a), r * Math.sin(a), 0.11 + 0.19 * Math.cos(a * 2));
    figure.rotation.set(0.057 * Math.cos(a + t), Math.sin(t * 0.72 + i) * 0.18, 0.14 * Math.cos(a));
  });
}

export function CommunityOrbit({ reduced }: { reduced: boolean }) {
  const guests = useRef<T.Group>(null!);
  const links = useRef<T.Mesh>(null!);
  const planet = useRef<T.Mesh>(null!);
  const ring = useShape(skyway);
  useLayoutEffect(() => pose(guests.current, 0), []);
  useMotion(reduced, (t) => {
    planet.current.rotation.y = t * 0.27;
    links.current.rotation.z = t * 0.12;
    pose(guests.current, t);
  });
  return (
    <group position-y={1.59} rotation-y={-0.22} scale={0.94}>
      <mesh ref={planet} rotation-z={-0.3}>
        <sphereGeometry args={[0.68, 44, 32]} />
        <shaderMaterial vertexShader={globeVertex} fragmentShader={globeFragment} toneMapped={false} />
      </mesh>
      <mesh rotation={[1.22, -0.32, -0.35]}>
        <torusGeometry args={[0.819, 0.012, 6, 80]} />
        <meshBasicMaterial color="#b1fffe" toneMapped={false} />
      </mesh>
      <mesh ref={links} geometry={ring} position-z={-0.16}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <group ref={guests}>
        {visitors.map((v) => (
          <Guest key={v.outfit} outfit={v} />
        ))}
      </group>
    </group>
  );
}
