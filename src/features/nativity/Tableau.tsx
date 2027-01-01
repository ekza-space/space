import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group } from "three";
import { Family } from "./Family";
import { Visitors } from "./Visitors";
import { tableau, type Motion, type Speaker, type StageLight } from "./model";

type Props = {
  cycle: StageLight; mobile: boolean; born: boolean; motion?: Motion; onSelect?: (who: Speaker) => void;
};

// A fixed point above the roof. The small eight-pointed Bethlehem star
// carved into the gable is a separate part of the stable.
function NorthStar({ motion, high }: { motion: Motion; high: boolean }) {
  const uniforms = useMemo(() => ({ shine: { value: 1 } }), []);
  useFrame(() => {
    uniforms.shine.value = 1.06 + (motion.reduced ? 0 : .17 * Math.sin(motion.time * 1.45)) +
      (motion.reduced ? 0 : .95 * Math.sin(motion.birth * Math.PI));
  });
  return <mesh position={[0, high ? 7.6 : 5.85, -1.5]} renderOrder={121}>
    <planeGeometry args={[6.5, 6.5]} />
    <shaderMaterial uniforms={uniforms} transparent depthWrite={false} toneMapped={false}
      vertexShader={`
        varying vec2 v;
        void main(){
          v=uv-.5;
          vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
          gl_Position=projectionMatrix*(center+vec4(position.xy,0.,0.));
        }
      `}
      fragmentShader={`
        varying vec2 v;
        uniform float shine;
        void main(){
          vec2 q=abs(v); float d=length(q);
          float spikes=exp(-q.x*245.-q.y*8.)+exp(-q.y*305.-q.x*12.);
          float small=exp(-abs(q.x-q.y)*285.-d*23.);
          float beam=exp(-q.x*140.-d*5.)*(1.-smoothstep(-.32,0.,v.y));
          float edge=1.-smoothstep(.38,.5,d);
          float rays=shine*(spikes*1.9+small*.88+.32*beam+exp(-d*9.)*.72);
          vec3 color=mix(vec3(1.,.62,.21),vec3(1.,1.,.97),smoothstep(.31,1.3,rays));
          gl_FragColor=vec4(color,edge*min(1.,rays));
        }
      `} />
  </mesh>;
}

export function Tableau({ cycle, mobile, born, motion, onSelect }: Props) {
  const local = useMemo(() => tableau(born), []);
  const cast = motion ?? local;
  const root = useRef<Group>(null!);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  useFrame((_, dt) => {
    if (motion) return;
    local.reduced = reduced.matches;
    if (!local.reduced) local.time += Math.min(.1, dt);
    local.birth = !born ? 0 : local.reduced ? 1 : Math.min(1, local.birth + dt / 4);
  }, -.5);
  const choose = onSelect ? (who: Speaker) => {
    // Three raycasts still reach objects beneath a hidden parent.
    for (let node: Group["parent"] = root.current; node; node = node.parent) if (!node.visible) return;
    onSelect(who);
  } : undefined;
  return <group ref={root}>
    <Family cycle={cycle} mobile={mobile} motion={cast} onSelect={choose} />
    <Visitors mobile={mobile} motion={cast} onSelect={choose} />
    <NorthStar motion={cast} high={!motion} />
  </group>;
}
