// Display-referred colours throughout. The distant sky and lake are one pass,
// behind the fully ray-pickable 3D table. The ridges scroll at different speeds.
export const backdrop = `
varying vec2 v;
uniform float time, aspect, azimuth;
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float mountain(float x) {
  return noise(vec2(x,21.))*.6+noise(vec2(x*2.,5.))*.24+noise(vec2(x*6.,11.))*.1+
    noise(vec2(x*17.,1.))*.04+noise(vec2(x*61.,7.))*.02;
}
void main() {
  vec2 p=vec2((v.x-.5)*aspect,v.y-.72);
  float yaw=sin(azimuth-.39);
  float sx=-.135*min(1.,aspect)+yaw*.24;
  float day=exp(-abs(p.x-sx)*3.2);
  float sky=clamp(p.y*3.9,0.,1.);
  vec3 c=mix(vec3(.69,.64,.59),vec3(.039,.084,.144),pow(sky,.68));
  c=mix(c,vec3(1.,.51,.29),day*(1.-sky)*.91);
  vec2 q=vec2(p.x-sx,p.y-.094);
  float radius=length(q);
  c+=vec3(.56,.23,.08)*exp(-9.*radius)+vec3(.45,.32,.13)*exp(-30.*radius);
  float wisps=noise(p*vec2(4.,64.)+time*.009)+noise(p*vec2(11.,175.)+2.)*.38;
  c+=vec3(.24,.146,.1)*smoothstep(.72,1.28,wisps)*(1.-sky);
  vec2 star=p*135.;
  float st=hash(floor(star));
  c+=.55*step(.97,st)*(1.-smoothstep(.02,.16,length(fract(star)-.5)))*sky;
  c+=vec3(.58,.42,.27)*(1.-smoothstep(.0001,.001,abs(radius-.082)))*.5;
  c=mix(c,vec3(1.,.956,.755),1.-smoothstep(.054,.055,radius));
  float h0=.128*mountain(6.*(p.x+yaw*.29)+17.);
  float h1=.172*mountain(3.5*(p.x+yaw*.42)+4.)-.03;
  float h2=.19*mountain(4.*(p.x+yaw*.55)-45.)-.055;
  if(p.y<h0) c=mix(vec3(.24,.31,.39),vec3(.96,.57,.37),day*.82)+vec3(.14,.08,.04)*(1.-p.y*9.);
  if(p.y<h1) c=mix(vec3(.105,.205,.28),vec3(.78,.385,.26),day*.72)+vec3(.12,.06,.02)*(1.-p.y*8.);
  if(p.y<h2) c=mix(vec3(.052,.126,.177),vec3(.58,.30,.23),day*.6);
  if(p.y<0.) {
    float z=-p.y;
    vec2 sea=vec2(p.x*3.,1.)/(z+.065);
    float wave=noise(sea*vec2(.8,17.)+time*.46)+.45*noise(sea*vec2(3.,43.)-time*.43);
    float sun=exp(-abs(p.x-sx)/(z*.44+.021));
    c=mix(vec3(.033,.087,.113),vec3(.27,.4,.45),exp(-z*10.));
    c+=vec3(.44,.16,.07)*day*exp(-z*5.);
    c+=vec3(1.,.58,.26)*sun*max(0.,wave-.45)*2.;
    c+=vec3(.055,.105,.127)*(wave-.65)*exp(-z*2.);
    c+=vec3(.014,.075,.08)*exp(-length(vec2(p.x,p.y+.36))*3.);
    c*=1.-smoothstep(.3,.84,z)*.74;
  }
  c*=1.-.52*smoothstep(.22,.85,length(v-.5));
  c+=(hash(gl_FragCoord.xy)-.5)*.021;
  gl_FragColor=vec4(c,1.);
}`;

export const deck = `
varying vec2 v;
uniform vec2 size;
uniform sampler2D map;
uniform vec2 points[6];
uniform float age;
void main(){
  vec2 p=v*size;
  vec2 cell=floor(p)+.5;
  vec2 local=abs(fract(p)-.5);
  vec2 fw=max(fwidth(p),vec2(.0001));
  vec2 line=1.-smoothstep(vec2(0.),fw*1.1,.5-local);
  float grid=max(line.x,line.y);
  vec3 c=vec3(.032,.086,.106)+vec3(.025,.055,.071)*v.y;
  c+=vec3(.025,.073,.075)*grid;
  c+=vec3(.08,.14,.15)*step(.97,min(line.x,line.y));
  vec4 a=texture2D(map,cell/size);
  float trail=a.r*(1.-grid*.8);
  c+=vec3(.025,.32,.34)*trail*trail;
  vec2 dx=vec2(1./size.x,0.),dy=vec2(0.,1./size.y);
  vec2 glow=texture2D(map,v).gb;
  glow+=(texture2D(map,v+dx).gb+texture2D(map,v-dx).gb+
         texture2D(map,v+dy).gb+texture2D(map,v-dy).gb)*.29;
  c+=vec3(.01,.29,.26)*glow.x+vec3(.47,.185,.032)*glow.y;
  c+=vec3(.14,.08,.035)*pow(v.y,5.)*exp(-abs(v.x-.28)*6.);
  vec2 edge=min(p,size-p);
  if(min(edge.x,edge.y)<.072)c+=vec3(.29,.44,.44);
  if(age<1.){
    float radius=1.+7.*age;
    float dist=100.;
    for(int i=0;i<6;i++)dist=min(dist,abs(length(p-points[i])-radius));
    c+=vec3(.95,.63,.24)*(1.-age)*(.68*exp(-7.*dist)+.17*exp(-dist));
  }
  if(a.a>.1){
    vec3 guide=a.a>.8?vec3(1.,.35,.27):vec3(1.,.81,.38);
    c=mix(c,guide,.38+.55*smoothstep(.28,.48,max(local.x,local.y)));
  }
  gl_FragColor=vec4(c,1.);
}`;

export const crystalVertex = `
varying vec3 n,tone;
varying float y;
void main(){
  n=normal;
  y=position.y+.5;
  tone=instanceColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
}`;
export const crystal = `
varying vec3 n,tone;
varying float y;
void main(){
  float top=max(n.y,0.);
  float side=.49+.18*n.z-.12*n.x;
  vec3 c=tone*mix(side*(.66+.44*y),1.,top);
  c+=vec3(.18,.22,.21)*pow(top,4.);
  c+=vec3(1.,.9,.63)*pow(max(0.,dot(n,normalize(vec3(-.4,.84,.48)))),14.)*.8;
  c+=tone*.35*smoothstep(.88,1.,y);
  gl_FragColor=vec4(c,1.);
}`;
