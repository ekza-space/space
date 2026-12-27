import { BackSide } from "three";

// Draw at the far plane, without parallax or camera translation. The lower
// cloud deck is visible through the gaps between floating walkways.
const vertex = `
varying vec3 direction;
void main(){
  direction = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
  gl_Position = p.xyww;
}`;
const fragment = `
varying vec3 direction;
float hash(vec2 p){
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float billows(vec2 p){
  mat2 r=mat2(1.63,1.22,-1.22,1.63);
  float a=0.;
  float w=.54;
  for(int i=0;i<5;i++){
    a+=w*noise(p);
    w*=.5;
    p=r*p+9.;
  }
  return a;
}
void main(){
  vec3 d=normalize(direction);
  vec3 sun=normalize(vec3(-.426,.209,-1.));
  float dist=length(d-sun);
  float h=max(d.y,0.);
  vec3 sky=mix(vec3(1.,.839,.65),vec3(.39,.765,.884),smoothstep(-.044,.36,h));
  sky=mix(sky,vec3(.146,.455,.762),smoothstep(.29,.92,h));
  vec2 p=d.xz/(abs(d.y)+.11);
  float cl=billows(p*1.48+34.);
  float cover=smoothstep(.48,.73,cl)*smoothstep(.005,.145,abs(d.y));
  vec3 cream=mix(vec3(.91,.892,.87),vec3(1.,.988,.918),smoothstep(.58,.73,cl));
  sky=mix(sky,cream,cover);
  // Successive ridges fall away into the valley mist.
  if(d.y<.18 && d.y>-.33){
    for(int i=0;i<3;i++){
      float layer=float(i);
      float ridge=billows(d.xz*vec2(7.,10.)+layer*16.);
      float edge=.19*ridge-.049-layer*.049;
      vec3 hill=mix(vec3(.76,.753,.72),vec3(.32,.566,.583),layer*.5);
      hill=mix(hill,vec3(.98,.878,.73),smoothstep(.0,.21,edge-d.y));
      sky=mix(sky,hill,smoothstep(-.003,.003,edge-d.y));
    }
  }
  sky=mix(sky,mix(vec3(.65,.778,.82),vec3(1.,.924,.81),smoothstep(.32,.66,cl)),smoothstep(.13,.33,-d.y));
  sky=mix(sky,vec3(.98,.842,.659),.68*exp(-dist*2.9));
  sky+=vec3(1.,.716,.347)*(.38*exp(-dist*6.)+.56*exp(-dist*20.));
  sky=mix(sky,vec3(1.,1.,.947),1.-smoothstep(.042,.046,dist));
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(sky,0.,1.),1.));
  #include <colorspace_fragment>
}`;
export function Daylight() {
  return (
    <>
      <mesh frustumCulled={false} renderOrder={100}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial
          side={BackSide}
          vertexShader={vertex}
          fragmentShader={fragment}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
