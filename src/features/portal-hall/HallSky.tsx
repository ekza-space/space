import type { LightCycle } from "./lightCycle";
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
uniform float daylight, twilight, elevation, drift;
uniform bool winter;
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
// Sample a fixed 3D grid on the unit sphere, avoiding a seam at the poles.
float stars(vec3 p){
  vec3 cell=floor(p);
  float seed=hash(cell.xy+cell.z*vec2(13.71,7.23));
  vec3 offset=fract(vec3(43.1,17.4,86.2)*seed)*.6+.2;
  float r=length(fract(p)-offset);
  return smoothstep(.57,1.,seed)*(1.-smoothstep(.015,.16,r));
}
vec3 skyTint(vec3 night, vec3 noon, vec3 dusk){
  return mix(mix(night,noon,daylight),dusk,twilight);
}
void main(){
  vec3 d=normalize(direction);
  vec3 sun=normalize(vec3(-.39*elevation+drift*.50,.15*elevation+.085,-1.));
  vec3 moon=normalize(vec3(-.39*elevation-drift*.50,-.22*elevation+.035,-1.));
  float dist=length(d-sun);
  float h=max(d.y,0.);
  vec3 sky=mix(vec3(1.,.839,.65),vec3(.39,.765,.884),smoothstep(-.044,.36,h));
  sky=mix(sky,vec3(.146,.455,.762),smoothstep(.29,.92,h));
  vec3 night=mix(vec3(.21,.26,.44),vec3(.039,.071,.165),smoothstep(.0,.37,h));
  night=mix(night,vec3(.014,.023,.07),smoothstep(.3,.96,h));
  float sunrise=smoothstep(-.15,.85,-drift);
  vec3 horizon=mix(vec3(1.,.53,.29),vec3(1.,.72,.69),sunrise);
  vec3 upper=mix(vec3(.48,.28,.48),vec3(.32,.44,.69),sunrise);
  vec3 dusk=mix(horizon,upper,smoothstep(-.03,.29,h));
  dusk=mix(dusk,vec3(.085,.126,.31),smoothstep(.16,.62,h));
  sky=skyTint(night,sky,dusk);
  float dark=(1.-daylight)*(1.-twilight);
  if(dark>.001 && d.y>.035){
    sky+=vec3(.81,.87,1.)*stars(d*81.)*dark*smoothstep(.04,.19,h);
  }
  vec2 p=d.xz/(abs(d.y)+.11);
  float cl=billows(p*1.48+34.);
  float cover=smoothstep(.48,.73,cl)*smoothstep(.005,.145,abs(d.y));
  vec3 cream=mix(vec3(.91,.892,.87),vec3(1.,.988,.918),smoothstep(.58,.73,cl));
  cream=skyTint(mix(vec3(.11,.14,.26),vec3(.22,.26,.42),cl),cream,
               mix(upper,horizon,cl));
  sky=mix(sky,cream,cover*(1.-.55*dark));
  // Successive ridges fall away into the valley mist.
  if(d.y<.18 && d.y>-.33){
    for(int i=0;i<3;i++){
      float layer=float(i);
      float ridge=billows(d.xz*vec2(7.,10.)+layer*16.);
      float edge=.19*ridge-.049-layer*.049;
      vec3 hill=mix(vec3(.76,.753,.72),vec3(.32,.566,.583),layer*.5);
      hill=mix(hill,vec3(.98,.878,.73),smoothstep(.0,.21,edge-d.y));
      hill=skyTint(mix(vec3(.137,.17,.33),vec3(.05,.085,.164),layer*.5),
                  hill,mix(mix(upper,horizon,.41),upper*.64,layer*.5));
      sky=mix(sky,hill,smoothstep(-.003,.003,edge-d.y));
    }
  }
  vec3 mist=skyTint(vec3(.055,.084,.165)+cl*.11,
                   mix(vec3(.65,.778,.82),vec3(1.,.924,.81),smoothstep(.32,.66,cl)),
                   mix(vec3(.32,.245,.47),vec3(1.,.708,.54),cl));
  sky=mix(sky,mist,smoothstep(.13,.33,-d.y));
  float shine=smoothstep(-.28,.07,elevation);
  sky=mix(sky,vec3(.98,.842,.659),.68*exp(-dist*2.9)*shine);
  sky+=vec3(1.,.716,.347)*(.38*exp(-dist*6.)+.56*exp(-dist*20.))*shine;
  sky=mix(sky,vec3(1.,1.,.947),shine*(1.-smoothstep(.042,.046,dist)));
  float radius=length(d-moon);
  sky+=vec3(.39,.55,1.)*dark*(.25*exp(-radius*6.)+.63*exp(-radius*24.));
  if(radius<.044){
    vec3 surface=vec3(.81,.87,1.)*(.98-.19*noise(d.xy*84.));
    sky=mix(sky,surface,dark*(1.-smoothstep(.04,.044,radius)));
  }
  if(winter && dark>.005 && d.y>.035){
    // A ribbon behind the star remains fixed on the sky as visitors move.
    float arc=d.y-.37-.055*sin(7.*d.x+3.*d.z)-.04*sin(13.*d.x);
    float veil=smoothstep(-.075,.015,arc)*exp(-max(arc,0.)*6.);
    sky+=mix(vec3(.13,.5,.5),vec3(.39,.21,.53),smoothstep(.02,.23,arc))
        *veil*dark*(.37+.53*noise(d.xz*vec2(98.,17.)));
    vec3 pole=normalize(vec3(-.237,.282,-1.));
    vec3 across=normalize(cross(pole,vec3(0.,1.,0.)));
    vec2 delta=vec2(dot(d,across),dot(d,cross(across,pole)));
    if(dot(d,pole)>.82){
      vec2 q=abs(delta);
      float r=length(q);
      float rays=exp(-q.x*485.-q.y*25.)+exp(-q.y*570.-q.x*37.);
      float diagonals=exp(-abs(q.x-q.y)*600.-r*77.);
      float halo=.44*exp(-r*14.)+.78*exp(-r*62.);
      vec3 star=vec3(1.,.79,.44)*halo+vec3(1.,.94,.76)*(rays*1.65+.7*diagonals);
      sky+=dark*(star+vec3(1.)*(1.-smoothstep(.004,.012,r)));
    }
  }
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(sky,0.,1.),1.));
  #include <colorspace_fragment>
}`;
export function HallSky({ cycle, winter }: { cycle: LightCycle; winter:boolean }) {
  return (
    <mesh frustumCulled={false} renderOrder={100}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        uniforms={{ ...cycle, winter:{ value:winter } }}
        side={BackSide}
        vertexShader={vertex}
        fragmentShader={fragment}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
