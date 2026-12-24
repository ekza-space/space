import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Group, Vector3 } from "three";
import { paintFragment, paintVertex } from "./light";
import { Paint, tau, type Point } from "./paint";
import { gate, gateY } from "./valley";

// A twisted orchard bough, moss, brass inlay and a faceted keystone in one batch.
function arch() {
  const b = new Paint();
  const rim = (a: number, r: number, z = 0): Point => [
    r * gate.width * Math.cos(a),
    r * gate.height * Math.sin(a),
    z,
  ];
  for (let i = 0; i < 44; i++) {
    const a = (i * tau) / 44,
      end = ((i + 1) * tau) / 44;
    b.pole(rim(a, 1.08), rim(end, 1.08), 0.21, 0.21, i % 11 === 0 ? 0xfeb152 : 0x6e3543, 8);
    for (const side of [-1, 1]) {
      b.pole(rim(a, 1.02, side * 0.19), rim(end, 1.02, side * 0.19), 0.043, 0.043, 0xffc357);
      const vine = (t: number) => rim(t, 1.14 + 0.067 * Math.sin(t * 8), side * 0.16);
      b.pole(vine(a), vine(end), 0.068, 0.068, 0x126854);
      if (i % 3 === 0) b.blob(...rim(a, 1.23, side * 0.12), 0.16, 0.12, 0.1, 0x047a68, 0xacf377);
      if (i % 4 === 0) b.blob(...rim(a, 1.09, side * 0.22), 0.064, 0.077, 0.05, 0xffb444, 0xfffbc0);
    }
  }
  for (const s of [-1, 1]) {
    b.blob(1.08 * s, -1.55, 0, 0.56, 0.71, 0.55, 0x323055, 0x73c373);
    b.blob(0.51 * s, 2.16, 0, 0.49, 0.21, 0.23, 0x076462, 0x98ed77);
    b.blob(0.79 * s, 2.02, 0.24, 0.14, 0.12, 0.14, 0xf8446b, 0xffb78f);
  }
  b.shape(
    [
      [0, 1.83, 0, 0, 0xffb540],
      [0, 2.27, 0, 0.38, 0xffca56],
      [0, 2.84, 0, 0, 0xfffbc4],
    ],
    4,
  );
  for (const z of [-0.2, 0.2])
    b.shape(
      [
        [0, 1.99, z, 0, 0x592798],
        [0, 2.27, z, 0.23, 0xaf65ff],
        [0, 2.61, z, 0, 0xbaffff],
      ],
      4,
    );
  return b.geometry();
}

const surface = /* glsl */ `
  varying vec2 p;
  uniform float time;
  void main(){
    float r = length(p);
    if(r>1.04) discard;
    float a = atan(p.y,p.x+.00001);
    float phase = 3.*a + 7.*r + .93*time;
    float ribbon = sin(phase+.68*sin(phase+3.*r-time));
    vec3 color = mix(vec3(.13,.06,.34),vec3(.59,.22,.92),.44+.36*ribbon+.2*r);
    color += vec3(.06,.66,.85)*pow(.5+.5*cos(phase+2.),4.)*r;
    color += vec3(.45,.86,1.)*pow(r,8.);
    color += vec3(.9,.7,.42)*exp(-abs(r-.96)*63.);
    vec2 cell = p*9.+vec2(0.,-.36*time);
    vec2 star = fract(cell)-.5;
    float seed = fract(sin(dot(floor(cell),vec2(27.1,61.7)))*419.7);
    color += smoothstep(.8,1.,seed)*exp(-length(star)*21.)*2.;
    float sparkle = abs(p.x*p.y)*66.+dot(p,p)*4.;
    color += vec3(1.,.92,.64)*1.45*exp(-sparkle*(1.9+.42*sin(time*2.)));
    gl_FragColor = vec4(color,1.);
  }
`;

export function ReturnGate({ leave, player }: { leave: () => void; player: Vector3 }) {
  const frame = useMemo(arch, []);
  useEffect(() => () => frame.dispose(), [frame]);
  const group = useRef<Group>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const line = useMemo(() => new Vector3(), []);
  useFrame(({ camera }, delta) => {
    if (!reduced.matches) uniforms.time.value += Math.min(0.1, delta);
    // Never let the gate hide the avatar while orbiting the camera.
    const node = group.current!;
    line.subVectors(player, camera.position);
    const t = (node.position.x - camera.position.x) * line.x + (node.position.z - camera.position.z) * line.z;
    const d = line.x * line.x + line.z * line.z;
    node.visible =
      t <= 0 ||
      t >= d ||
      Math.hypot(
        camera.position.x + (line.x * t) / d - gate.x,
        camera.position.z + (line.z * t) / d - gate.z,
      ) > 1.6;
  });
  return (
    <group ref={group} name="Portal Hall return" position={[gate.x, gateY, gate.z]} rotation-y={gate.yaw}>
      <mesh geometry={frame}>
        <shaderMaterial
          uniforms={uniforms}
          side={DoubleSide}
          vertexShader={paintVertex}
          fragmentShader={paintFragment}
        />
      </mesh>
      <mesh
        scale={[gate.width, gate.height, 1]}
        onClick={(e) => {
          if (!group.current?.visible || e.delta > 5 || e.distance > 22) return;
          e.stopPropagation();
          leave();
        }}
      >
        <circleGeometry args={[1.01, 48]} />
        <shaderMaterial
          uniforms={uniforms}
          side={DoubleSide}
          vertexShader={`
          varying vec2 p;
          void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
        `}
          fragmentShader={surface}
        />
      </mesh>
    </group>
  );
}
