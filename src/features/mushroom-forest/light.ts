// All palette values are painted in sRGB. These unlit shaders write
// display colours directly, independent of the host's tone mapping.
export const skyVertex = `
varying vec3 ray;
void main() {
  ray = vec3(position.xy / vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.) * mat3(viewMatrix);
  gl_Position=vec4(position.xy,1.,1.);
}`;

const noise = `
float hash(vec2 p) {
  vec3 p3=fract(p.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}`;
export const skyFragment = `
varying vec3 ray;
uniform float time;
${noise}
void main() {
  vec3 d=normalize(ray);
  float r=distance(d,normalize(vec3(.34,.197,-1.)));
  float h=smoothstep(.04,.63,d.y);
  vec3 c=mix(vec3(1.,.79,.59),vec3(.31,.69,.91),h);
  c=mix(c,vec3(.13,.37,.74),smoothstep(.58,1.,d.y));
  vec2 p=d.xz/max(.075,d.y)*2.+vec2(.018*time,0.);
  float clouds=noise2(p)*.67+noise2(p*2.5)*.22+noise2(p*6.2)*.11;
  c=mix(c,vec3(1.,.93,.82),smoothstep(.49,.69,clouds)*smoothstep(.12,.32,d.y)*.8);
  c+=vec3(1.,.61,.22)*.76*exp(-r*4.3);
  c=mix(c,vec3(1.,1.,.9),1.-smoothstep(.046,.048,r));
  gl_FragColor=vec4(c,1.);
}`;

export const paintVertex = `
attribute vec4 paint;
uniform float time;
varying vec3 tint;
varying vec3 world;
varying float edge;
void main() {
  vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
  #endif
  world=(modelMatrix*p).xyz;
  edge=paint.w;
  #ifndef WATER
    world.x+=edge*.084*sin(world.x*.7+world.z*.59+time*1.64);
  #endif
  float d=length(world-cameraPosition);
  vec3 haze=mix(vec3(.22,.63,.69),vec3(.99,.81,.76),smoothstep(45.,207.,d));
  float f=1.-exp(-.0105*max(0.,d-11.));
  tint=mix(paint.rgb,haze,f*.96);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;

export const paintFragment = `
varying vec3 tint;
varying vec3 world;
uniform vec3 player;
void main() {
  #ifdef CANOPY
    // Cut away just the trees between the follow camera and avatar.
    vec3 v=player-cameraPosition;
    float t=dot(world-cameraPosition,v)/dot(v,v);
    if(t<1.02 && distance(world,cameraPosition+t*v)<mix(4.,1.65,t)) discard;
  #endif
  vec3 c=tint;
  float sun=dot(normalize(world-cameraPosition),normalize(vec3(.34,.197,-1.)));
  float shaft=sin(world.x*1.18-world.y*.49+sin(world.z*.47))*.5+.5;
  float light=smoothstep(.72,1.,sun);
  shaft*=1.-smoothstep(19.,50.,distance(cameraPosition,world));
  c+=vec3(.21,.105,.027)*light*(.45+.46*shaft*shaft);
  #ifdef LEAVES
    vec2 uv=world.xz+world.y*vec2(.57,.12);
    float dapples=sin(uv.x*2.4+sin(uv.y*4.))*sin(uv.y*1.6+sin(uv.x*1.8));
    float near=1.-smoothstep(7.,39.,distance(world,cameraPosition));
    c=mix(c,c*vec3(.59,.76,.83),near*(.08+.34*smoothstep(.21,.87,dapples)));
    c+=vec3(.115,.069,.012)*near*smoothstep(.38,.9,-dapples);
  #endif
  gl_FragColor=vec4(c,1.);
}`;

export const waterFragment = `
uniform float time;
varying vec3 world;
varying vec3 tint;
varying float edge;
${noise}
void main() {
  vec2 p=world.xz;
  vec3 v=normalize(world-cameraPosition);
  float wave=noise2(p*vec2(.65,3.65)+vec2(time*.19,time*.41));
  float crest=noise2(p*vec2(1.9,8.)+vec2(-time*.34,time*.23));
  float ripples=wave*.7+crest*.3;
  float horizon=1.-smoothstep(.04,.65,-v.y+.28*(ripples-.5));
  vec3 c=mix(tint,vec3(.76,.96,1.),horizon*.68);
  float gleam=1.-smoothstep(0.,.32,abs(v.x-.29+.08*(wave-.5)));
  float reflection=noise2(vec2((p.x+v.x*8.)*.46,p.y*.14+5.*v.z)+ripples*.44);
  c=mix(c,vec3(.08,.42,.5),smoothstep(.55,.94,reflection)*.41);
  c+=vec3(.19,.21,.17)*(wave-.45);
  c=mix(c,vec3(1.,.92,.64),gleam*horizon*.49);
  c+=vec3(.64,.58,.4)*smoothstep(.76,.88,ripples-abs(v.x-.29)*.15+.08*gleam);
  c=mix(c,vec3(.91,1.,.95),smoothstep(.78,.92,edge+.08*wave));
  gl_FragColor=vec4(c,1.);
}`;

export const glintVertex = `
attribute vec4 light;
uniform float time;
uniform float pixelScale;
varying vec4 tint;
void main() {
  vec3 p=position;
  float phase=p.x*3.+p.y+p.z*7.;
  float pulse=sin(time*2.2+phase);
  if(light.a<.4) {
    p+=vec3(.66*cos(phase+time),pulse*.42,.51*sin(.6*time+phase));
  }
  vec4 v=modelViewMatrix*vec4(p,1.);
  tint=vec4(light.rgb,(.8+.2*pulse)*(1.-smoothstep(12.,52.,-v.z)));
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp(light.a*pixelScale*(1.+.17*pulse)/max(.5,-v.z),1.,144.);
}`;
export const glintFragment = `
varying vec4 tint;
void main(){
  vec2 p=abs(gl_PointCoord*2.-1.);
  float r=length(p);
  float star=max(0.,1.-min(p.x,p.y)*11.-max(p.x,p.y)*1.56);
  gl_FragColor=vec4(tint.rgb,(pow(max(0.,1.-r),3.)*.73+star)*tint.a);
}`;
