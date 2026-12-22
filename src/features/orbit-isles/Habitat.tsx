import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, Color, InstancedMesh, Object3D, Points } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cell, center, index, materials, UNIT } from "./model";

// The sky is painted in view directions, so the planet stays at infinity.
export function Horizon() {
  return (
    <mesh renderOrder={-50} frustumCulled={false}>
      <sphereGeometry args={[132, 32, 20]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        vertexShader={`varying vec3 line;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        line=p.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`}
        fragmentShader={`varying vec3 line;
        float hash(vec2 p) {vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
          q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        void main(){
          vec3 d=normalize(line);
          float h=d.y+.022*sin(6.*d.x+3.*d.z);
          vec3 air=mix(vec3(.95,.67,.77),vec3(.45,.54,.93),smoothstep(-.1,.17,h));
          air=mix(air,vec3(.085,.075,.32),smoothstep(.08,.52,h));
          air=mix(air,vec3(.28,.24,.60),smoothstep(.08,.65,-h));
          float w=sin(5.*d.x+2.3*d.z+1.2*sin(d.z*4.));
          air+=vec3(.01,.14,.085)*exp(-13.*abs(h-.245-.10*w));
          air+=vec3(.14,.11,.08)*exp(-75.*abs(h+.02-.015*w));
          vec2 p=vec2(atan(d.z,d.x),asin(clamp(d.y,-1.,1.)))*43.;
          float s=hash(floor(p));
          vec2 f=fract(p)-.5;
          air+=vec3(.76,.91,1.)*smoothstep(.70,1.,s)*(1.-smoothstep(.0,.021+.04*s,length(f)));
          if(s>.988)air+=vec3(.7)*max(0.,1.-min(abs(f.x),abs(f.y))*52.-max(abs(f.x),abs(f.y))*6.);
          if(d.z<0.) {
            vec2 q=(d.xy-vec2(-.159,.117))/.081;
            float r=length(q);
            vec2 e=mat2(.94,-.342,.342,.94)*q;
            float ring=length(vec2(e.x,e.y*4.9));
            air+=vec3(.25,.18,.07)*exp(-3.*abs(r-1.));
            vec3 stone=mix(vec3(.64,.36,.74),vec3(1.,.85,.63),smoothstep(-.9,.75,dot(q,vec2(.75,.65))));
            stone+=.055*sin(15.*e.y+1.1*sin(4.*e.x))+.07*smoothstep(.75,1.,r);
            air=mix(stone,air,smoothstep(.969,1.,r));
            if(e.y<0.||r>1.)air=mix(air,vec3(1.,.94,.85),.83*(1.-smoothstep(.05,.19,abs(ring-1.52)))+.65*(1.-smoothstep(.01,.06,abs(ring-1.85))));
          }
          gl_FragColor=vec4(air,1.);
        }`}
      />
    </mesh>
  );
}

type Piece = [number, number, number, number, number, number, string, number?, number?];
const boxes = (map: Uint8Array, slot: number) => {
  const body: Piece[] = [],
    caps: Piece[] = [],
    petals: Piece[] = [],
    lights: Piece[] = [],
    crystals: Piece[] = [];
  for (let id = 0; id < map.length; id++) {
    const value = map[id];
    if (!value) continue;
    const [i, j, k] = cell(id),
      [x, y, z] = center(i, j, k);
    const top = !map[index(i, j + 1, k)];
    if (
      !top &&
      map[index(i, j - 1, k)] &&
      map[index(i + 1, j, k)] &&
      map[index(i - 1, j, k)] &&
      map[index(i, j, k + 1)] &&
      map[index(i, j, k - 1)]
    )
      continue;
    const palette = materials[value];
    const noise = (id * 373 + 91) % 131;
    // Keep the enamel edge slightly proud of the wall, so their faces
    // never coincide on phones with a lower-precision depth buffer.
    body.push([x, y - 0.091, z, 1.374, 1.215, 1.374, palette.wall]);
    const shaded = map[index(i + 1, j + 1, k)] || map[index(i, j + 1, k + 1)];
    caps.push([
      x,
      y + 0.561,
      z,
      1.398,
      0.275,
      1.398,
      palette.cap,
      0,
      (shaded ? 0.71 : 1) * (0.88 + noise * 0.00135),
    ]);
    if (!top) continue;
    const ground = y + UNIT * 0.5;
    if (value === 7) {
      // Every bloom bead opens into a five-petal luminous flower.
      for (let n = 0; n < 5; n++) {
        const a = (n * Math.PI * 2) / 5 + noise;
        petals.push([
          x + Math.sin(a) * 0.31,
          ground + 0.13,
          z + Math.cos(a) * 0.31,
          0.45,
          0.35,
          0.53,
          n % 2 ? "#ffd2df" : "#ff87b9",
          a,
        ]);
      }
      lights.push([x, ground + 0.27, z, 0.33, 0.38, 0.33, "#fff7ae"]);
    } else if (value === 6) {
      lights.push([x, ground + 0.008, z, 0.56, 0.05, 0.56, "#fffde5", Math.PI / 4]);
      for (const sign of [-1, 1])
        lights.push([x + 0.48 * sign, ground + 0.014, z, 0.113, 0.04, 0.11, "#fff6b6"]);
    } else if (value === 1 && noise < 28) {
      for (let n = 0; n < 3; n++)
        petals.push([
          x - 0.37 + 0.17 * n,
          ground + 0.055,
          z + 0.29 + (n % 2) * 0.12,
          0.22,
          0.09,
          0.36,
          n === 1 ? "#c5fa8f" : "#58cfab",
          noise * 0.1 + n * 0.7,
        ]);
    } else if (value === 3) {
      lights.push([x - 0.22, ground + 0.011, z - 0.16, 0.46, 0.017, 0.048, "#c9fcff", -0.22]);
      lights.push([x + 0.08, ground + 0.011, z + 0.02, 0.19, 0.017, 0.048, "#b0faff", -0.22]);
    }
  }

  // Decorative islands live outside the playable grid.
  for (let n = 0; n < 18; n++) {
    const a = n * 2.39996,
      radius = 40 + (n % 5) * 5.2;
    const x = Math.sin(a) * radius,
      y = ((n * 23) % 17) - 11,
      z = Math.cos(a) * radius;
    const size = 1.5 + (n % 4) * 0.63;
    crystals.push([x, y - 1.5, z, size * 1.7, size * 2.1, size * 1.7, "#8773cc", a]);
    petals.push([x, y, z, size * 1.67, size * 0.7, size * 1.67, slot === 1 ? "#6cd7cb" : "#ed84bd", a]);
    for (let i = -1; i <= 1; i++)
      crystals.push([
        x + size * i * 0.35,
        y + 0.4,
        z,
        0.82,
        size * (i === 0 ? 2.45 : 1.3),
        0.87,
        i === 0 ? "#fff1c7" : "#a8efff",
        a,
      ]);
  }
  return { body, caps, petals, lights, crystals };
};

function Batch({ pieces, children, lit = false }: { pieces: Piece[]; children: ReactNode; lit?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const capacity = Math.max(8, 2 ** Math.ceil(Math.log2(pieces.length || 1)));
  useLayoutEffect(() => {
    const mesh = ref.current,
      matrix = new Object3D(),
      color = new Color();
    if (!mesh) return;
    mesh.count = pieces.length;
    pieces.forEach(([x, y, z, w, h, d, c, angle = 0, shade = 1], i) => {
      matrix.position.set(x, y, z);
      matrix.scale.set(w, h, d);
      matrix.rotation.y = angle;
      matrix.updateMatrix();
      mesh.setMatrixAt(i, matrix.matrix);
      mesh.setColorAt(i, color.set(c).multiplyScalar(shade));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [pieces]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, capacity]} frustumCulled={false}>
      {children}
      {lit ? (
        <meshBasicMaterial toneMapped={false} />
      ) : (
        <meshStandardMaterial roughness={0.77} metalness={0.025} />
      )}
    </instancedMesh>
  );
}

function Pollen() {
  const particles = useRef<Points>(null);
  const positions = useMemo(
    () =>
      new Float32Array(
        Array.from({ length: 360 }, (_, i) =>
          i % 3 === 1 ? 0.34 + ((i * 17) % 127) / 19 : Math.sin(i * i + 23 * i) * 15,
        ),
      ),
    [],
  );
  useFrame(({ clock }) => {
    if (particles.current) {
      particles.current.rotation.y = clock.elapsedTime * 0.017;
      particles.current.position.y = Math.sin(clock.elapsedTime * 0.7) * 0.17;
    }
  });
  return (
    <points ref={particles}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#fff6c7" size={0.048} transparent opacity={0.8} depthWrite={false} />
    </points>
  );
}

export function Habitat({ map, slot }: { map: Uint8Array; slot: number }) {
  const parts = useMemo(() => boxes(map, slot), [map, slot]);
  const bevel = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 1, 0.063), []);
  useEffect(() => () => bevel.dispose(), [bevel]);
  return (
    <>
      <Horizon />
      <fog attach="fog" args={["#dfbbef", 27, 84]} />
      <hemisphereLight args={["#fffaff", "#c2b3ff", 1.85]} />
      <directionalLight position={[-6, 10, 4]} color="#fff0d5" intensity={2.1} />
      <directionalLight position={[3, 4, -7]} color="#a9dfff" intensity={1.28} />
      <Batch pieces={parts.body}>
        <boxGeometry />
      </Batch>
      <Batch pieces={parts.caps}>
        <primitive object={bevel} attach="geometry" />
      </Batch>
      <Batch pieces={parts.petals}>
        <dodecahedronGeometry args={[0.58, 0]} />
      </Batch>
      <Batch pieces={parts.crystals}>
        <octahedronGeometry args={[0.66, 0]} />
      </Batch>
      <Batch pieces={parts.lights} lit>
        <boxGeometry />
      </Batch>
      <Pollen />
    </>
  );
}
