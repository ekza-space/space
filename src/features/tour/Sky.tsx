import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector2 } from "three";

// The sky is shaded once in screen space. Only the distant layers track the
// camera. All nearby geometry (including the ring and its deck) is in world space.
export function Sky({ reduced }: { reduced: boolean }) {
  const uniforms = useMemo(
    () => ({ t: { value: 0 }, aspect: { value: 1 }, drift: { value: new Vector2() } }),
    []
  );
  useFrame(({ size, camera }, dt) => {
    uniforms.aspect.value = size.width / size.height;
    uniforms.drift.value.set(camera.position.x * 0.012, camera.position.y * 0.026);
    if (!reduced) uniforms.t.value += Math.min(0.1, dt);
  });
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        uniforms={uniforms}
        vertexShader={`
      varying vec2 coord;
      void main(){coord=uv; gl_Position=vec4(position.xy,1.,1.);}
      `}
        fragmentShader={`
      varying vec2 coord;
      uniform float aspect, t;
      uniform vec2 drift;
      float hash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
      }
      float fbm(vec2 p) {
        float sum=0.,amp=.53;
        for(int i=0;i<5;i++){
          sum+=amp*noise(p);
          p=mat2(1.63,-1.23,1.23,1.63)*p + 13.4;
          amp*=.48;
        }
        return sum;
      }
      vec3 star(vec2 p,float scale,float density,float size){
        vec2 c=floor(p*scale), q=fract(p*scale);
        float s=hash(c);
        vec2 d=q-(.12+.76*vec2(hash(c+9.4),hash(c-81.)));
        float r=length(d)*scale/size;
        float twinkle=.74+.25*sin(s*180.+t*.85);
        float l=exp(-r*r)+.19*exp(-r*.36);
        if(scale<11.)l+=.23*exp(-min(abs(d.x),abs(d.y))*350.)*exp(-r*.16);
        return step(1.-density,s)*l*twinkle*mix(vec3(.48,.78,1.),vec3(1.,.92,.88),hash(c+3.));
      }
      void main(){
        float slim=step(aspect,1.);
        vec2 uv=coord, p=(uv-.5)*vec2(aspect,1.), q=p+drift;
        vec2 haze=q*vec2(2.5,4.7);
        float cloud=fbm(haze+.14*fbm(haze*1.9));
        float ridges=fbm(haze*2.7+cloud*2.2);
        float ribbon=p.y-.06-.31*p.x+.38*(cloud-.47)+.10*(ridges-.5);
        float bands=exp(-abs(ribbon)*6.)*.87+exp(-abs(ribbon)*16.)*.48;
        vec3 col=mix(vec3(.016,.03,.095),vec3(.075,.067,.20),.65*cloud);
        col+=vec3(.095,.135,.34)*pow(cloud,2.)+.07*vec3(.22,.6,1.)*ridges;
        vec3 dust=mix(vec3(.15,.24,.86),vec3(.65,.12,.87),smoothstep(.0,.68,p.x));
        dust=mix(dust,vec3(.015,.66,.79),smoothstep(.49,.96,ridges));
        col+=dust*bands*cloud*ridges*1.32;
        col+=vec3(.27,.44,.82)*exp(-abs(p.y+.14)*4.3)*(.36+.77*ridges);
        col+=star(q,64.,.43,3.8)*.72+star(q+6.8,29.,.35,.90)*.93+star(q-9.,9.,.25,.13)*1.25;

        // A moon with a lit atmosphere and a thin band of orbiting dust.
        vec2 m=(p-vec2(mix(-.045*aspect,-.35*aspect,slim)-drift.x*.11*(1.-slim),.32-.245*slim))/mix(.085,.033,slim);
        float r=length(m);
        vec2 a=mat2(.935,.355,-.355,.935)*m;
        float orbit=length(a*vec2(1.,5.0));
        float belt=(.38+.39*noise(a*90.))*(smoothstep(1.18,1.32,orbit)-smoothstep(1.42,1.85,orbit));
        belt+=.46*exp(-abs(orbit-1.94)*42.);
        col+=vec3(.21,.56,.94)*.39*exp(-abs(r-1.)*6.);
        if(r<1.){
          vec3 n=vec3(m,sqrt(max(0.,1.-r*r)));
          float shade=dot(n,normalize(vec3(.89,.46,-.32)));
          float rock=fbm(n.xy*4.3+n.z*3.)+.11*noise(m*52.);
          col=mix(vec3(.028,.052,.152)+.03*rock,vec3(.22,.4,.86)+rock*vec3(.41,.44,.39),smoothstep(-.22,.6,shade));
          col+=vec3(.43,.69,1.)*exp(-n.z*6.)*max(0.,shade+.16);
        }
        if(a.y<0. || r>1.) col+=belt*vec3(.49,.68,1.);

        // Fog between several ridgelines gives the islands a visible horizon.
        for(int i=0;i<3;i++){
          float fi=float(i);
          float xx=(p.x+drift.x*(1.+fi*.35))*3.+fi*23.55;
          float y=-.155-.055*fi+.085*(noise(vec2(xx*3.,.1))-.5)+.19*(noise(vec2(xx*1.5,7.))-.5)+.017*noise(vec2(xx*24.,.1));
          vec3 mountain=mix(vec3(.12,.21,.44),vec3(.037,.068,.18),fi*.45);
          col=mix(col,mountain+vec3(.1,.12,.19)*exp(-abs(p.y-y)*21.),1.-smoothstep(y,y+.004,p.y));
        }
        col+=vec3(.22,.35,.64)*.4*exp(-abs(p.y+.18)*10.);
        col+=.014*(hash(gl_FragCoord.xy)-.5);
        gl_FragColor=vec4(col,1.);
      }
      `}
      />
    </mesh>
  );
}
