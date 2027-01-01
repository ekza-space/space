import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, Points, type PointLight } from "three";
import { Kit, seed, dispose, halo } from "../academy/kit";
import type { Motion } from "./model";

function town(mobile: boolean) {
  const k = new Kit(), random = seed(1901);
  const pick = (palette: string[]) => palette[Math.floor(palette.length * random())];
  const stone = ["#9f7970", "#cab09a", "#d4b895", "#b7998c"];
  const glow = ["#ffb35a", "#ffe29d", "#af6235", "#ffcb81", "#443452"];
  const leaves = ["#3a655e", "#304550", "#446564"];
  const tau = Math.PI * 2;
  k.cyl([0, -.38, 0], 38, .72, "#998079", 56, 1);
  // Bands of violet hills, a walled town and lamplit windows beyond the ridge.
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * tau;
    k.ball([Math.cos(a) * 32, -1.2, Math.sin(a) * 32],
      [6 + random() * 6, 4 + random() * 7, 5 + random() * 4], pick(["#585283", "#625574", "#474372"]), 1);
  }
  for (let tier = 0; tier < 3; tier++) {
    for (let i = -10; i <= 10; i++) {
      const x = i * 2.45 + random(), z = -10 - 4.7 * tier - random() * 1.3;
      const base = (1 + Math.sin(x * .36 + tier * .51)) * .96 + tier * 1.21 - 1.45;
      const w = 1.7 + random() * 1.7, h = base + 1.25 + random() * 1.7;
      k.box([x, h / 2 - .3, z], [w, h + .6, 2.9], pick(stone));
      k.box([x, h, z], [w + .16, .15, 3.06], "#f8dbb1");
      if (random() < .39) {
        k.ball([x, h + .09, z], [w * .4, w * .38, w * .4], pick(stone), 1);
      } else {
        k.box([x, h + .18, z + 1.37], [w, .32, .14], pick(stone));
      }
      for (const side of [-.25, .25]) {
        const c = pick(glow);
        k.box([x + side * w, h - .72, z + 1.46], [.28, .4, .08], c, undefined, 2);
        k.ball([x + side * w, h - .52, z + 1.46], [.14, .14, .041], c, 0, 2);
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const x = side * (4 + 16 * random()), z = 2 - random() * 13;
      const h = 2 + random() * 3;
      if (Math.abs(x) < 8 && z > -3) continue;
      k.cyl([x, h * .22, z], .1, h * .5, "#4e3535", .13, 6);
      if (i % 3) {
        k.ball([x, h * .6, z], [.46, h * .55, .46], pick(leaves), 1);
      } else {
        for (let n = 0; n < 6; n++) {
          const a = n * 2.4;
          k.ball([x + Math.sin(a), h * .45 + random(), z + Math.cos(a)], [1.32, .79, 1.12], pick(leaves), 1);
        }
      }
    }
    for (let i = 0; i < 26; i++) {
      const x = side * (2.9 + random() * 12), z = -1.05 - random() * 6;
      k.ball([x, -.14, z], [1 + random(), .44 + random() * .76, .9], pick(stone), 0);
    }
    for (let n = 0; n < 16; n++) {
      const x = (1.45 + n * .21) * side;
      k.ball([x, .003, 1.52 + n * .325], [.26 + random() * .15, .12, .23], pick(stone), 0);
    }
    for (let n = 0; n < (mobile ? 60 : 100); n++) {
      const x = side * (2.7 + random() * 9), z = .5 + random() * 5.3;
      if (Math.abs(x) < 5 && z < 3) continue;
      for (let j = 0; j < 5; j++) {
        const tip = x + (random() - .5) * .46;
        k.bar([x, -.03, z], [tip, .12 + random() * .35, z + random() * .19], .004, "#e4ae5e", .041, 3);
      }
    }
  }
  // Fine flecks of straw and irregular paving catch the lantern light.
  for (let i = 0; i < 158; i++) {
    const x = (random() - .5) * 13, z = random() * 8 - 1;
    k.ball([x, -.035, z], [.12 + random() * .48, .028, .13 + random() * .27], pick(stone), 0);
  }
  for (let i = 0; i < 71; i++) {
    k.box([(random() - .5) * 4.8, .009, random() * 2.9], [.18, .008, .016], "#ffd596", [0, random() * Math.PI, 0]);
  }
  const group = k.finish();
  for (const part of group.children) part.castShadow = false;
  halo(group, [0, .016, .3], 8.5, 6, "#180e24", .93, true);
  return group;
}

export function Bethlehem({ mobile, motion }: { mobile: boolean; motion: Motion }) {
  const model = useMemo(() => town(mobile), [mobile]);
  useEffect(() => () => dispose(model), [model]);
  const dust = useRef<Points>(null!);
  const light = useRef<PointLight>(null!);
  const sparks = useMemo(() => {
    const r = seed(2719);
    return Float32Array.from({ length: (mobile ? 120 : 260) * 3 }, (_, i) =>
      i % 3 === 1 ? .18 + 5.2 * r() : 12 * (r() - .5));
  }, [mobile]);
  useFrame(() => {
    dust.current.rotation.y = motion.reduced ? 0 : motion.time * .03;
    const glow = motion.reduced ? 0 : Math.sin(motion.birth * Math.PI);
    light.current.intensity = 4.2 + 5.5 * motion.birth + 20 * glow;
  });
  return <>
    <mesh frustumCulled={false} renderOrder={-100}>
      <sphereGeometry args={[1, 28, 16]} />
      <shaderMaterial side={BackSide} depthWrite={false}
        vertexShader={`
          varying vec3 v;
          void main(){
            v=position;
            vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
            gl_Position=p.xyww;
          }
        `}
        fragmentShader={`
          varying vec3 v;
          float hash(vec2 p){return fract(sin(dot(mod(p,200.),vec2(13.13,71.5)))*4275.95);}
          void main(){
            vec3 d=normalize(v);
            float h=max(0.,d.y);
            vec3 col=mix(vec3(.74,.37,.31),vec3(.19,.16,.35),smoothstep(.0,.24,h));
            col=mix(col,vec3(.027,.043,.15),smoothstep(.13,.62,h));
            vec2 uv=vec2(atan(d.x,-d.z),asin(d.y))*76.;
            vec2 i=floor(uv);
            vec2 q=fract(uv)-.18-.64*vec2(hash(i),hash(i+1.));
            float a=hash(i+2.);
            col+=vec3(1.,.88,.75)*step(.89,a)*smoothstep(.12,.33,h)*exp(-length(q)*24.);
            gl_FragColor=vec4(col,1.);
          }
        `} />
    </mesh>
    <primitive object={model} dispose={null} />
    <fog attach="fog" args={["#524276", 9, 44]} />
    <hemisphereLight args={["#a7c7ff", "#ad776b", .88]} />
    <directionalLight color="#9ab6ff" intensity={1.8} position={[-6, 11, -7]} />
    <directionalLight color="#ffd6a4" intensity={.64} position={[3, 5, 8]} />
    <pointLight ref={light} position={[0, 2.15, 2.39]} distance={11} color="#ffbb65" />
    <points ref={dust}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[sparks, 3]} /></bufferGeometry>
      <pointsMaterial color="#ffe7a2" size={.017} opacity={.55} transparent toneMapped={false} depthWrite={false}/>
    </points>
  </>;
}
