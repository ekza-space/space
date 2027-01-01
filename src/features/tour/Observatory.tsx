import { useMemo, useRef, useEffect, Suspense } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { AdditiveBlending, DoubleSide, Group, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { surfaceVertex } from "../portal-hall/gatewayShaders";
import { Exhibit } from "./Exhibits";
import { githubMap, githubStop, githubTab, ids, isExhibit } from "./content";
import { GitHubMark, networkFragment } from "./GitHubGate";

const tau = Math.PI * 2;
export const SPAN = 11;
const lit = "#8dfbe8";

function Rim({
  r,
  width,
  color,
  count = 1,
  part = 0.88,
  glow = false,
  z = 0,
}: {
  r: number;
  width: number;
  color: string;
  count?: number;
  part?: number;
  glow?: boolean;
  z?: number;
}) {
  const shape = useMemo(() => {
    const pieces = Array.from({ length: count }, (_, i) =>
      new TorusGeometry(
        r,
        width,
        10,
        Math.max(4, Math.ceil(128 / count)),
        count === 1 ? tau : (tau * part) / count
      ).rotateZ((i * tau) / count)
    );
    const out = mergeGeometries(pieces);
    pieces.forEach((p) => p.dispose());
    return out;
  }, [r, width, count, part]);
  return (
    <mesh position-z={z} geometry={shape}>
      {glow ? (
        <meshBasicMaterial color={color} toneMapped={false} />
      ) : (
        <meshStandardMaterial color={color} metalness={0.5} roughness={0.38} />
      )}
    </mesh>
  );
}

type StopProps = { onRead: () => void; index: number; reduced: boolean; enter: () => void; active: boolean };
function Portal({ reduced, enter, index, active }: StopProps) {
  const github = index === githubStop;
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    if (active)
      return () => {
        canvas.style.cursor = "";
      };
  }, [active, canvas]);
  const ring = useRef<Group>(null!);
  const uniforms = useMemo(() => ({ t: { value: 0 } }), []);
  useFrame((_, dt) => {
    if (reduced) return;
    const time = (uniforms.t.value += Math.min(0.08, dt));
    ring.current.rotation.z = time * 0.082;
  });
  return (
    <group position={[2.26, 1.91, -3.85]} rotation-y={-0.46} scale={1.71}>
      <mesh
        onPointerOver={() => {
          if (active) canvas.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          canvas.style.cursor = "";
        }}
        onClick={(e) => {
          if (active && e.delta < 6) {
            e.stopPropagation();
            if (github) window.open(githubMap, githubTab.target, "noopener,noreferrer");
            else enter();
          }
        }}
      >
        <circleGeometry args={[1, 96]} />
        <shaderMaterial
          vertexShader={surfaceVertex}
          uniforms={uniforms}
          side={DoubleSide}
          toneMapped={false}
          fragmentShader={
            github
              ? networkFragment
              : `
      varying vec2 aperture;
      uniform float t;
      float hash(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
      }
      void main(){
        vec2 p=aperture;
        float r=length(p);
        if(r>1.) discard;
        float a=atan(p.y,p.x+.0001);
        float swirl=a+3.1*pow(r,1.3)-.19*t;
        vec2 uv=vec2(cos(swirl),sin(swirl))*r;
        float n=noise(uv*5.+t*.08)*.67+noise(uv*14.)*.23+noise(uv*32.)*.10;
        vec3 col=mix(vec3(.026,.08,.20),vec3(.18,.22,.85),n*r);
        float v=.5+.5*cos(3.*swirl+3.*n);
        vec3 band=mix(vec3(.23,.36,1.),vec3(.086,.95,.94),v);
        col+=band*pow(r,2.)*(.25+.8*n);
        for(int i=1;i<=5;i++){
          float off=float(i)*.67;
          float d=r-.58-.12*cos(3.*swirl+off+t*.24)-.34*n;
          float b=1./(1.+d*d*(200.+900.*off));
          col+=band*b*(.098+.05*off)*(.55+.45*cos(a*3.+off));
        }
        col+=vec3(.64,1.,1.)*(.7*exp(-abs(r-.982)*44.)+.19*exp(-abs(r-.88)*16.));
        vec2 q=uv*17.;
        float s=hash(floor(q));
        col+=step(.68,s)*vec3(.64,.95,1.)*exp(-length(fract(q)-.5)*24.)*(1.3+.5*sin(s*560.+t));
        gl_FragColor=vec4(col,1.);
      }
      `
          }
        />
      </mesh>
      {github && (
        <Suspense fallback={null}>
          <GitHubMark />
        </Suspense>
      )}
      <Rim r={1.044} width={0.095} color="#17234b" />
      <Rim r={1.06} width={0.073} color="#a8bcdb" count={16} part={0.922} z={0.053} />
      <Rim r={0.974} width={0.022} color={github ? "#fff1ff" : "#ddffff"} glow z={0.1} />
      <Rim r={1.01} width={0.026} color="#344873" z={0.114} />
      <Rim r={1.083} width={0.016} color="#2a3c64" z={0.127} />
      <Rim r={1.13} width={0.008} color={github ? "#b296ff" : "#75cfff"} z={0.02} glow />
      <group ref={ring}>
        <Rim r={1.052} width={0.008} color={github ? "#ffd9fc" : lit} count={20} glow part={0.54} z={0.133} />
        <Rim r={1.151} width={0.007} color="#dacaff" count={4} glow part={0.39} />
        <Rim
          r={0.955}
          width={0.0045}
          color={github ? "#faacff" : "#60ffff"}
          count={56}
          glow
          part={0.56}
          z={0.11}
        />
      </group>
      <mesh position-z={0.15} scale={1.46} renderOrder={1} raycast={() => null}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={surfaceVertex}
          depthWrite={false}
          transparent
          toneMapped={false}
          blending={AdditiveBlending}
          fragmentShader={`varying vec2 aperture;
          void main(){float r=length(aperture)*1.46;
          float a=.76*exp(-abs(r-.975)*16.)+.24*exp(-abs(r-1.)*5.);
          gl_FragColor=vec4(${github ? ".78,.32,1." : ".19,.85,1."},a*(1.-smoothstep(1.3,1.46,r)));}`}
        />
      </mesh>
    </group>
  );
}

function Platform({ radius, hero = false }: { radius: number; hero?: boolean }) {
  const uniforms = useMemo(() => ({ hero: { value: Number(hero) } }), [hero]);
  return (
    <group scale={radius}>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[1, 128]} />
        <shaderMaterial
          uniforms={uniforms}
          toneMapped={false}
          vertexShader={surfaceVertex}
          fragmentShader={`
        varying vec2 aperture;
        uniform float hero;
        float line(float d,float s){return 1.-smoothstep(0.,max(fwidth(d)*1.5,s),abs(d));}
        void main(){
          vec2 p=aperture;
          float r=length(p),a=atan(p.y,p.x+.00001);
          vec3 col=mix(vec3(.135,.192,.317),vec3(.31,.43,.61),p.y*.45+.49);
          col+=vec3(.02,.08,.145)*cos(r*8.);
          col+=vec3(.27,.20,.50)*exp(-length((p-vec2(-.43,.2))*vec2(5.,1.4)));
          col+=vec3(.12,.67,.8)*exp(-length((p-vec2(.48,.45))*vec2(6.,1.8)));
          col*=1.-.52*line(sin(a*8.),.016)*smoothstep(.41,.44,r);
          col*=1.-.65*line(r-.80,.008);
          col*=1.-.44*line(r-.89,.005);
          col*=1.-.55*line(r-.935,.004);
          col*=1.-.56*line(r-.417,.004);
          vec3 led=vec3(.29,.98,1.);
          float e=step(.24,abs(sin(a*4.)));
          col+=led*e*(.99*line(r-.86,.012)+.4*exp(-abs(r-.86)*47.));
          col+=led*.67*line(r-.96,.005)*step(.48,sin(a*54.));
          col+=vec3(.75,.91,1.)*.43*line(r-.75,.002);
          col+=led*.46*line(r-.448,.005);
          col*=1.-.75*exp(-dot(p,p)*9.)*hero;
          gl_FragColor=vec4(col,1.);
        }`}
        />
      </mesh>
      <mesh position-y={-0.084}>
        <cylinderGeometry args={[1, 1, 0.165, 96]} />
        <meshStandardMaterial color="#243151" metalness={0.64} />
      </mesh>
      <mesh position-y={-0.27}>
        <cylinderGeometry args={[0.975, 0.7, 0.25, 64]} />
        <meshStandardMaterial color="#1a243a" roughness={0.55} />
      </mesh>
      <group rotation-x={-Math.PI / 2}>
        <Rim r={0.992} width={0.024} color="#657898" count={18} z={-0.027} />
        <Rim r={1.005} width={0.008} color={lit} glow z={-0.075} />
        <Rim r={0.996} width={0.021} color="#354468" count={20} z={-0.126} />
        <Rim r={0.967} width={0.007} color="#a786ff" glow z={-0.188} />
      </group>
    </group>
  );
}

function Stop(props: StopProps) {
  const { index, reduced } = props;
  const gate = !isExhibit(index);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const portrait = aspect <= 1;
  // Leave room for the emblem and the outer rim on near-square tablets.
  const gateShift = index === githubStop ? Math.min(0.56, (aspect - 1.18) * 1.75) : 0;
  return (
    <group position-x={SPAN * index}>
      <Platform radius={2.25} hero />
      <group position-x={portrait ? -0.52 : gateShift}>
        <group position={[2.15, -0.045, -3.86]}>
          <Platform radius={gate ? 2.45 : 2.08} />
        </group>
        <group position={[2.1, 0, -3.5]} scale={portrait ? 0.76 : 1}>
          <group position={[-2.1, 0, 3.5]}>
            {gate ? (
              <Portal {...props} />
            ) : (
              <group
                position={[2.05, 0.1, -3.1]}
                scale={1.23}
                onClick={(event) => {
                  if (props.active && event.delta < 6) {
                    event.stopPropagation();
                    props.onRead();
                  }
                }}
              >
                <Suspense fallback={null}>
                  <Exhibit index={index} reduced={reduced} />
                </Suspense>
              </group>
            )}
          </group>
        </group>
      </group>
      <mesh position={[portrait ? 0.8 : 1.04, -0.16, -1.92]} rotation-y={portrait ? -0.38 : -0.51}>
        <boxGeometry args={[1.48, 0.18, 3.8]} />
        <meshStandardMaterial color="#233253" />
      </mesh>
    </group>
  );
}

const length = SPAN * (ids.length - 1);

export function Observatory({
  walking,
  onRead,
  index,
  destination,
  reduced,
  enter,
}: {
  index: number;
  walking: boolean;
  onRead: () => void;
  destination: number;
  reduced: boolean;
  enter: () => void;
}) {
  return (
    <>
      <mesh position={[length / 2, -0.145, 0]}>
        <boxGeometry args={[length, 0.22, 1.64]} />
        <meshStandardMaterial color="#253656" />
      </mesh>
      {[-0.79, 0.79].map((z) => (
        <mesh key={z} position={[length / 2, -0.028, z]}>
          <boxGeometry args={[length, 0.035, 0.038]} />
          <meshBasicMaterial color={lit} toneMapped={false} />
        </mesh>
      ))}
      {Array.from(
        { length: ids.length },
        (_, i) =>
          Math.abs(i - index) < (walking ? 3 : 2) && (
            <Stop
              onRead={onRead}
              key={i}
              index={i}
              active={i === destination}
              reduced={reduced}
              enter={enter}
            />
          )
      )}
    </>
  );
}
