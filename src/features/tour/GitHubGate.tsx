import { useLoader } from "@react-three/fiber";
import { TextureLoader } from "three";
import mark from "./github.svg";

// Concentric lanes branch into pairs as they travel out from the hub.
// Each pair shares a pulse so the split reads as a single moving signal.
export const networkFragment = /* glsl */ `
  varying vec2 aperture;
  uniform float t;

  float bloom(float d, float k) {
    return 1. / (1. + d*d*k*k);
  }

  void main() {
    vec2 p = aperture;
    float r = length(p);
    float angle = atan(p.y, p.x + 0.00001);
    vec3 violet = vec3(.54,.24,1.);
    vec3 ice = vec3(.38,.87,1.);
    vec3 rose = vec3(.99,.48,.86);
    vec3 c = vec3(.038,.019,.11) + violet * .15 * r;
    float glow = sin(5.*angle + 7.*r - t*.6) * .5 + .5;
    c += mix(violet,rose,glow) * .27 * pow(r,3.);
    float d = abs(r-.945);
    c += mix(rose,violet,.5+.5*cos(angle*3.+t)) * (.67*bloom(d,18.)+.31*bloom(d-.045,80.));
    float sweep = fract(r*3.1 - t*.27);
    c += .20 * violet * pow(sweep,8.) * smoothstep(.44,.8,r);

    // Keep a dark, uncluttered center behind the mark.
    if(r>.43){
      float a = angle * 12. / 6.2831853 + .058*t;
      float lane = floor(a+.5);
      float side = abs(fract(a+.5)-.5);
      float u = (r - .45) * 2.;
      float branch = smoothstep(.24,.62,u)*.26;
      float span = abs(side-branch)*r;
      float id = sin(lane*2.0943951);
      vec3 ink = mix(ice,rose,id*.5+.5);
      float packet = fract(t*.5+lane*1.25);
      float signal = bloom(u-packet,21.);
      c += ink*(.24+.80*signal)*(bloom(span,70.)+ .20*bloom(span,20.));
      c += ink * bloom(length(vec2(span,.72*(u-packet))),43.);
      float nodes = min(abs(u-.23),abs(u-.79));
      float dist = length(vec2(span,nodes));
      c += vec3(.96,.83,1.)*bloom(dist,39.);
      c += ice*.16*bloom(side-.45,98.)*step(.5,sin(r*180.));
    }
    c += mix(ice,rose,glow)*(.73*bloom(r-.445,178.)+.27*bloom(r-.445,28.));
    c += .75 * vec3(.95,.74,1.) * bloom(r-.967,137.);
    gl_FragColor = vec4(c,1.);
  }`;

export function GitHubMark() {
  const texture = useLoader(TextureLoader, mark);
  return (
    <mesh position-z={0.04} raycast={() => null}>
      <planeGeometry args={[0.68, 0.68]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
