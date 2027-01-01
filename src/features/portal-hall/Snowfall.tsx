import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { seed } from "../academy/kit";

// A single draw, with flakes anchored in world space. Wrap at the far
// edges of a box around the camera so the bridges stay snowy as well.
export function Snowfall({mobile, light}: {mobile: boolean; light: boolean}) {
  const count = light ? (mobile ? 560 : 1200) : (mobile ? 1650 : 3600);
  const particles = useMemo(() => {
    const random = seed(1225);
    return Float32Array.from({ length: count * 3 }, () => random());
  }, [count]);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const uniforms = useMemo(() => ({ t: {value:0}, pixel: {value:1} }), []);
  useFrame(({gl,size},dt) => {
    if (!reduced.matches) uniforms.t.value += Math.min(dt,.08) * (light ? .68 : 1);
    // A few larger flakes stay legible against a sunlit sky.
    uniforms.pixel.value = (light ? 1.45 : 1) * gl.getPixelRatio() * Math.min(1.35,Math.max(.7,size.height/720));
  });
  return <points frustumCulled={false} renderOrder={180}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[particles,3]} />
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} toneMapped={false} uniforms={uniforms}
      vertexShader={`
        uniform float t, pixel;
        varying float opacity;
        void main(){
          float size=fract(position.z*391.73);
          float angle=position.x*87.8;
          float y=fract(position.y-t*(.033+.042*size))*19.-.15;
          vec2 offset=vec2(.55*sin(angle+t*.83)+.39*t, .43*cos(angle+t*.64));
          vec2 xz=mod(position.xz*36.+offset-cameraPosition.xz+18.,36.)-18.;
          vec3 point=vec3(xz.x+cameraPosition.x, y, xz.y+cameraPosition.z);
          vec4 view=viewMatrix*vec4(point,1.);
          float z=-view.z;
          opacity=smoothstep(.35,2.1,z)*(1.-smoothstep(12.,18.,length(xz)))
             *smoothstep(.05,.47,y)*(1.-smoothstep(15.,18.,y))*(.5+.45*size);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp((11.+25.*size)/max(1.,z),1.35,8.5)*pixel;
        }
      `}
      fragmentShader={`
        varying float opacity;
        void main(){
          float r=length(gl_PointCoord-.5);
          gl_FragColor=vec4(.91,.97,1.,opacity*(1.-smoothstep(.1,.5,r)));
        }
      `} />
  </points>;
}
