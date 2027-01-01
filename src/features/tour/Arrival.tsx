import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { Group, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { IslandScenery } from "../portal-hall/IslandScenery";
import { MeadowScene } from "../portal-hall/MeadowScene";
import GateSurfaces from "../portal-hall/GateSurfaces";
import { HallSession } from "../portal-hall/navigation";
import { scenery } from "../portal-hall/season";
import { LightCycle } from "../portal-hall/lightCycle";
import { useHallAvatar } from "../portal-hall/useHallAvatar";
import hallUrl from "../portal-hall/hall.glb?url";

export const handoff = 0.64;
const ease = MathUtils.smoothstep;
const lerp = MathUtils.lerp;

// The same plaza, island bridges and planted beds used by the shared room.
// No physics, registration, roster, room transport or enter events in this shot.
export function Arrival({ progress: p }: { progress: number }) {
  const session = useMemo(() => new HallSession(), []);
  const { season } = useSyncExternalStore(session.subscribe, session.snapshot);
  const { display, tourLight } = scenery[season];
  const decorated = display !== "none";
  const night = tourLight === "night";
  const cycle = useMemo(() => {
    const clock = new LightCycle();
    clock.update(tourLight, 0);
    return clock;
  }, [tourLight]);
  const mobile = useThree((s) => s.size.width < 850);
  const hall = useLoader(GLTFLoader, hallUrl, (l) => l.setMeshoptDecoder(MeshoptDecoder));
  const { model, action, mixer, idle } = useHallAvatar("/avatars/defaults/orbit.glb");
  const runner = useRef<Group>(null!);
  const run = action("run");
  const target = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    if (p >= handoff) return;
    const cam = camera as PerspectiveCamera;
    const narrow = size.width <= 760 && size.width <= size.height;
    const low = size.height < 560 && !narrow;
    const center = ease(p, 0.02, 0.31);
    const step = ease(p, 0, 0.52);
    const lift = ease(p, 0.29, handoff);
    const z = lerp(18.25, display === "stable" ? 6.6 : decorated ? 5.25 : 1.4, step);
    const ground = 0.81 * (1 - ease(z, 7.7, 9.55));
    const actor = runner.current;
    actor.position.set(0, ground, z);
    actor.rotation.y = Math.PI;
    const speed = ease(p, 0, 0.04) * (1 - ease(p, 0.43, 0.52));
    idle.setEffectiveWeight(1 - speed);
    run.play().setEffectiveWeight(speed);
    mixer.setTime((18.25 - z) * 0.23);

    const aim = decorated ? (low ? 0.59 : narrow ? 0.445 : 0.55) : low ? 0.44 : narrow ? 0.339 : 0.505;
    const fov = lerp(decorated ? (narrow ? 76 : 59) : narrow ? 70 : low ? 52 : 51, 63, center) + lift * 10;
    const distance = lerp(narrow ? 9.6 : low ? 8.3 : 9.45, 6, center) + lift * 3;
    const y = lerp(narrow ? 3.86 : 3.44, 2.1, center) + ground + lift * 16;
    cam.position.set(lerp(narrow ? 1.55 : 2.08, 0, step) + Math.sin(step * Math.PI) * 0.54, y, z + distance);
    cam.fov = fov;
    const shiftX = narrow ? 0 : -0.215 * (1 - center);
    const shiftY = (0.5 - aim) * (1 - center);
    cam.setViewOffset(
      size.width,
      size.height,
      size.width * shiftX,
      size.height * shiftY,
      size.width,
      size.height
    );
    cam.lookAt(target.set(0, ground + (decorated ? 1.8 + center * 1.2 : 1.55) + lift * 32, z - 1.6 * center));
    cam.rotation.z = -Math.sin(Math.PI * lift) * 0.105;
    cam.updateProjectionMatrix();
  }, -1);
  return (
    <>
      <hemisphereLight args={night ? ["#99baff", "#786198", .64] : ["#fff6dc", "#afbea8", .86]} />
      <directionalLight position={[-45, 61, -85]} color={night ? "#8dabff" : "#ffdfae"} intensity={night ? 1.15 : 2.25} />
      <directionalLight position={[41, 31, 53]} color="#daebff" intensity={night ? .48 : .95} />
      {night && <pointLight position={[0, 5, 4]} color="#ffcb8c" intensity={32} distance={15} />}
      <primitive object={hall.scene} dispose={null} />
      <IslandScenery />
      <MeadowScene
        interactive="tour"
        session={session}
        cycle={cycle}
        mobile={mobile}
        grassInstances={mobile ? 12500 : 29500}
        visibleGrass={mobile ? 12500 : 29500}
      />
      <GateSurfaces daylight={cycle.daylight} session={session} enabled={false} mobile={mobile} />
      <group ref={runner}>
        <primitive object={model} scale={0.334} position-y={1.266} dispose={null} />
        <Shadow position-y={0.069} opacity={0.55} scale={[2.04, 1.44, 1]} colorStop={0.12} />
      </group>
    </>
  );
}

// A short flight through the cloud layer bridges the two camera paths.
// The full frame is opaque only at the handoff above the plaza.
export function Flight({ progress }: { progress: number }) {
  const values = useMemo(() => ({ p: { value: 0 }, aspect: { value: 1 } }), []);
  useFrame(({ size }) => {
    values.p.value = progress;
    values.aspect.value = size.width / size.height;
  });
  return (
    <mesh frustumCulled={false} renderOrder={10000}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        transparent
        depthTest={false}
        depthWrite={false}
        uniforms={values}
        vertexShader="varying vec2 coord;void main(){coord=position.xy;gl_Position=vec4(position.xy,0.,1.);}"
        fragmentShader={`
      varying vec2 coord;
      uniform float p,aspect;
      float rnd(float n){return fract(sin(n*43.183)*956.123);}
      void main(){
        float phase=smoothstep(.35,.91,p);
        float mask=smoothstep(.38,.62,p)*(1.-smoothstep(.66,.91,p));
        vec2 v=coord*vec2(aspect,1.);
        float r=length(v);
        float a=atan(v.y,v.x+.0001)/6.2831853;
        float id=floor(a*173.);
        float s=fract(a*173.)-.5;
        float z=fract(rnd(id)+phase*1.25);
        float line=exp(-abs(s)*28.)*exp(-abs(r-z*z*2.8)*10.)*r;
        vec3 blue=mix(vec3(.29,.80,1.),vec3(.39,.21,.87),.5+.5*sin(a*25.132741+r));
        vec3 color=mix(vec3(.87,.98,1.),blue,smoothstep(.05,1.25,r)*.9);
        color=mix(color,vec3(.04,.04,.18),smoothstep(.42,.85,phase)*.91);
        float arc=exp(-abs(r-2.8*smoothstep(.45,.94,p))*12.);
        color+=.43*arc+line;
        gl_FragColor=vec4(color,clamp(mask+(arc+line)*mask,0.,1.));
      }`}
      />
    </mesh>
  );
}
