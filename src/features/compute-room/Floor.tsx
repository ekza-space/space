// Analytic reflections of the overhead rails, wall strips and display. A single
// surface avoids a second render of the classroom and its visiting VRMs.
const vertexShader = `
varying vec3 world;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  world=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const fragmentShader = `
varying vec3 world;
float hash(vec2 p){
 vec3 s=fract(p.xyx*vec3(.1031,.1030,.0973));
 s+=dot(s,s.yzx+33.33);
 return fract((s.x+s.y)*s.z);
}
float band(float x,float r){return exp(-x*x/(r*r));}
void main(){
 vec2 uv=world.xz;
 vec3 v=normalize(world-cameraPosition);v.y=-v.y;
 vec2 grid=abs(fract(uv+vec2(.5,0.))-.5);
 float random=hash(floor(uv+vec2(.5,0.)));
 float grain=hash(floor(uv*vec2(590.,170.)))-.5;
 float rough=.05+grain*.052;
 float seam=max(grid.x,grid.y);
 float fade=1.-smoothstep(0.,2.55,abs(uv.x));
 vec3 base=vec3(.052,.067,.079)*(.44+.56*fade)*(.92+random*.16+grain*.24);
 base*=1.-.7*smoothstep(.494,.5,seam);
 base+=.028*band(seam-.491,.0018);
 float grate=step(1.80,abs(uv.x))*step(abs(uv.x),2.13);
 base*=1.-grate*.83*step(.22,fract(uv.y*22.));
 float side=(2.39-sign(v.x)*uv.x)/max(.001,abs(v.x));
 float wall= (v.z>0.?7.-uv.y:5.+uv.y)/max(.001,abs(v.z));
 float ceilT=3.63/max(.001,v.y);
 vec3 refl=vec3(.015,.024,.029);
 if(ceilT<min(side,wall)){
   vec2 reflected=uv+v.xz*ceilT;
   float strip=abs(reflected.x)-1.09;
   refl+=vec3(.32,.44,.53)*(band(strip,rough*4.)+.24*band(strip,.72))*(1.-.63*band(fract(reflected.y*.5)-.5,.07));
 }else if(side<wall){
   vec3 p=world+v*side;
   float bar=fract((p.z+5.)/3.+.5)-.5;
   refl+=vec3(.20,.29,.35)*band(bar,rough*1.6)*smoothstep(0.,.55,p.y);
 }else{
   vec3 p=world+v*wall;
   refl+=vec3(.047,.063,.078)*(1.-smoothstep(1.3,2.4,abs(p.x)))*smoothstep(.2,1.35,p.y);
   refl+=vec3(.18,.075,.016)*band(abs(p.x)-2.20,.12);
   if(v.z<0.)refl+=vec3(.17,.18,.18)*band(p.x+.91,.64)*band(p.y-1.85,.56);
 }
 base+=refl*(.38+.48*pow(1.-v.y,2.))*smoothstep(0.,.8,2.46-abs(uv.x));
 float d=abs(uv.x);
 float paint=band(d-1.67,.019)+.70*band(d-1.61,.005);
 paint+=step(1.67,d)*step(d,1.77)*step(.84,fract((uv.y+d*.7)*3.));
 base=mix(base,vec3(.78,.32,.052),clamp(paint,0.,1.));
 base+=vec3(.75,.36,.065)*band(d-2.27,.017);
 base+=vec3(.11,.055,.014)*band(d-2.27,.115);
 base*=.43+.57*smoothstep(0.,.55,2.49-d);
 gl_FragColor=vec4(base,1.);
 #include <colorspace_fragment>
}`;
export function Floor() {
  return (
    <mesh position={[0, 0, 1]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[6, 12]} />
      <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} toneMapped={false} />
    </mesh>
  );
}
