import { BackSide } from "three";

// Directional panorama. Project the sea onto a plane below the terrace,
// so distant ridgelines stay fixed while the water moves with the viewer.
const fragment = /* glsl */ `
varying vec3 world;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float hills(vec2 p){
  return .54*noise(p)+.25*noise(p*2.15)+.115*noise(p*4.8)+.055*noise(p*11.)+.022*noise(p*25.);
}
void main(){
  vec3 d=normalize(world-cameraPosition);
  vec2 az=normalize(d.xz+vec2(.0001));
  float h=d.y, dist=length(d-normalize(vec3(.327,.117,-1.)));
  float warmth=exp(-2.2*dist);
  vec3 sun=vec3(1.,.699,.439);
  vec3 horizon=mix(vec3(.74,.69,.635),vec3(1.,.746,.538),warmth);
  vec3 sky=mix(horizon,vec3(.242,.345,.406),smoothstep(.0,.48,h));
  sky=mix(sky,vec3(.054,.107,.166),smoothstep(.38,1.,h));
  float clouds=hills(az*vec2(3.2,4.6)+vec2(5.,h*18.));
  sky+=vec3(.136,.102,.069)*(clouds-.42);
  sky+=sun*(.14*exp(-5.*dist)+.35*exp(-21.*dist));
  sky=mix(sky,vec3(1.,.971,.831),1.-smoothstep(.025,.027,dist));
  if(h<.24){
    for(int i=0;i<3;i++){
      float j=float(i);
      float a=hills(az*(5.+2.*j)+vec2(15.+42.*j,4.));
      float ridge=a*.205-.052-.032*j-.049*exp(-12.*dist);
      float base=-.006-j*.019;
      vec3 rock=mix(vec3(.115,.174,.198),horizon,.71-.214*j+.09*a);
      rock=mix(rock,horizon,.11*(1.-smoothstep(base,.09,h)));
      sky=mix(sky,rock,smoothstep(base-.001,base,h)*(1.-smoothstep(ridge,ridge+.0016,h)));
    }
  }
  if(h<-.004){
    vec2 p=cameraPosition.xz+d.xz*(cameraPosition.y+2.7)/(-h);
    float wave=noise(p*vec2(.67,7.))*.64+.36*noise(p*vec2(.24,2.1));
    float path=abs(dot(az,normalize(vec2(1.,.327))))+(wave-.5)*.11;
    vec3 sea=mix(vec3(.078,.149,.17),vec3(.424,.482,.49),exp(h*7.));
    sea+=.087*(wave-.45);
    sea+=sun*(.65*exp(-23.*path)*smoothstep(.25,.68,wave)+.08*warmth);
    sky=mix(sky,sea,1.-smoothstep(-.05,-.005,h));
  }
  gl_FragColor=vec4(sky+(hash(gl_FragCoord.xy)-.5)*.012,1.);
}
`;
export function Horizon() {
  return (
    <mesh renderOrder={-100}>
      <sphereGeometry args={[106, 40, 28]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        vertexShader="varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}"
        fragmentShader={fragment}
      />
    </mesh>
  );
}
