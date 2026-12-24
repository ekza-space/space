import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { CuboidCollider, RigidBody, useRapier } from "@react-three/rapier";
import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import type { OrbitControls as Orbit } from "three-stdlib";
import { Player } from "../../components/player";
import { Island } from "./Island";
import { center, START, TILE, WIDTH, starsOn, tileAt } from "./model";
import type { TrailSession } from "./session";

// The HTML grid handles painting, focus and keyboard activation. Fit a
// parallel projection to that exact rectangle after rotation or a resize.
function EditorCamera({ session }: { session: TrailSession }) {
  const set = useThree(s => s.set);
  const get = useThree(s => s.get);
  const camera = useMemo(() => {
    const c = new OrthographicCamera(-16,16,20,-20,.1,240);
    c.position.set(0, Math.sqrt(3) * 40, 40);
    c.lookAt(0,0,0);
    return c;
  }, []);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [set, get, camera]);
  const last = useRef<DOMRect | undefined>(undefined);
  const size = useThree(s => s.size);
  useLayoutEffect(() => { last.current = undefined; }, [size]);
  useFrame(() => {
    const rect = session.grid;
    if (!rect?.width || rect === last.current) return;
    last.current = rect;
    const zoom = rect.width / (TILE * WIDTH);
    const cx = rect.x + rect.width / 2 - size.left;
    const cy = rect.y + rect.height / 2 - size.top;
    camera.left = -cx / zoom;
    camera.right = (size.width - cx) / zoom;
    camera.bottom = -(size.height - cy) / zoom;
    camera.top = cy / zoom;
    camera.updateProjectionMatrix();
  });
  return null;
}

function Sky() {
  const aspect = useThree(s => s.size.width / s.size.height);
  const uniforms = useMemo(() => ({ aspect: { value: 1 } }), []);
  useLayoutEffect(() => { uniforms.aspect.value = aspect; }, [aspect, uniforms]);
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2,2]} />
      <shaderMaterial depthWrite={false} depthTest={false} uniforms={uniforms}
        vertexShader={`varying vec2 vUv;
          void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`}
        fragmentShader={`varying vec2 vUv;
          uniform float aspect;
          float hash(vec2 p) {
            vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
            q+=dot(q,q.yzx+33.33);
            return fract((q.x+q.y)*q.z);
          }
          void main(){
            vec2 uv=vec2(vUv.x*aspect,vUv.y);
            vec3 night=vec3(.05,.065,.185);
            vec3 dusk=vec3(.265,.255,.58);
            vec3 c=mix(night,dusk,1.-smoothstep(.05,1.05,uv.y));
            c+=vec3(.23,.07,.17)*exp(-3.8*distance(uv,vec2(.12*aspect,.43)));
            c+=vec3(.0,.22,.29)*exp(-3.1*distance(uv,vec2(.91*aspect,.69)));
            c+=vec3(.18,.11,.175)*smoothstep(.5,1.,1.-uv.y);
            vec2 p=uv*34.;
            float r=hash(floor(p));
            vec2 f=fract(p)-mix(vec2(.18),vec2(.82),vec2(hash(floor(p)+7.),hash(floor(p)-12.)));
            c+=smoothstep(.62,1.,r)*(1.-smoothstep(.0,.025+.04*r,length(f)))*.8;
            vec2 a=abs(f);
            if(r>.986)c+=vec3(.42,.65,.86)*max(0.,1.-min(a.x,a.y)*67.-max(a.x,a.y)*7.);
            gl_FragColor=vec4(c,1.);
          }`} />
    </mesh>
  );
}

function Solids({ board }: { board: string }) {
  const { rapier } = useRapier();
  return (
    <RigidBody type="fixed" colliders={false}>
      {Array.from(board, (_, i) => {
        const tile = tileAt(board, i);
        if (!tile) return null;
        const [x,y,z] = center(i, tile.height);
        return <CuboidCollider key={i} args={[TILE/2, 1+y/2, TILE/2]} position={[x,y/2-1,z]}
          friction={0} frictionCombineRule={rapier.CoefficientCombineRule.Min} />;
      })}
    </RigidBody>
  );
}

type Props = {
  session: TrailSession;
  avatar: string;
  avatarHeightScale?: number;
  strictAvatar: boolean;
  enabled: boolean;
};

const spawn = center(START, 1.65);
function Run({ session, avatar, avatarHeightScale, strictAvatar, enabled }: Props) {
  const followTarget = useMemo(() => new Vector3(), []);
  const orbit = useRef<Orbit>(null);
  const camera = useMemo(() => {
    const c = new PerspectiveCamera(60, 1, .1, 180);
    c.position.set(0, 6.05, spawn[2] + 8.6);
    c.lookAt(new Vector3(...spawn));
    return c;
  }, []);
  const set = useThree(s => s.set);
  const get = useThree(s => s.get);
  const aspect = useThree(s => s.size.width / s.size.height);
  useLayoutEffect(() => {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [camera, set, get]);
  return (
    <>
      <OrbitControls ref={orbit} camera={camera} target={spawn} enabled={enabled} enablePan={false}
        minDistance={6} maxDistance={22} minPolarAngle={.39} maxPolarAngle={1.34} />
      <Solids board={session.snapshot().board} />
      <Player charPath={avatar} avatarHeightScale={avatarHeightScale} strictAvatar={strictAvatar}
        followTarget={followTarget} spawnPosition={spawn} fallResetY={-5}
        controlsEnabled={enabled} onPosition={position => {
          const controls = orbit.current;
          if (controls) {
            camera.position.sub(controls.target);
            controls.target.copy(followTarget);
            camera.position.add(controls.target);
          }
          if (enabled) session.visit(position, performance.now());
        }} />
    </>
  );
}

export default function TrailWorld(props: Props) {
  const { session } = props;
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const edit = view.mode === "edit";
  const stars = useMemo(() => starsOn(view.board), [view.board]);
  return (
    <>
      <Sky />
      <hemisphereLight args={["#fff9f4", "#bfacf9", 1.85]} />
      <directionalLight position={[-7,11,4]} intensity={1.93} color="#ffefce" />
      <directionalLight position={[2,4,-8]} intensity={1.4} color="#a0dfff" />
      <Island board={view.board} edit={edit} collected={view.collected} ready={edit || view.collected.length === stars.length} />
      {edit ? <EditorCamera session={session} /> :
        <Run key={view.attempt} {...props} enabled={props.enabled && view.mode === "play"} />}
    </>
  );
}
