import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { hall } from "./hall";
import { dispose } from "./kit";
import type { Academy, Room } from "./session";
import Lecture from "./Lecture";
import { Immersive } from "./XR";
const Studio = lazy(() => import("./piano/Studio"));

type Props = { session: Academy; room: Room; avatar: string };
function Lens({ session, room }: { session: Academy; room: Room }) {
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set);
  const lens = useMemo(() => new T.PerspectiveCamera(42, 1, 0.025, 90), []);
  const rig = useRef<T.Group>(null);
  const drag = useMemo(
    () => ({ id: -1, x: 0, y: 0, dx: 0, dy: 0, az: 0, el: 0, zoom: 1, first: true, look: new T.Vector3() }),
    [room],
  );
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    const previous = get().camera;
    set({ camera: lens });
    return () => {
      set({ camera: previous });
    };
  }, [lens, get, set]);
  useLayoutEffect(() => {
    const surface = gl.domElement;
    const start = (e: PointerEvent) => {
      if (e.button !== 0 || session.snapshot().xr) return;
      if (
        room === "math" &&
        e.clientX > innerWidth * 0.46 &&
        e.clientX < innerWidth * 0.81 &&
        e.clientY > innerHeight * 0.14 &&
        e.clientY < innerHeight * 0.65
      )
        return;
      drag.id = e.pointerId;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.dx = drag.az;
      drag.dy = drag.el;
    };
    const move = (e: PointerEvent) => {
      if (drag.id !== e.pointerId) return;
      const limit = room === "piano" ? 2.9 : 0.62;
      drag.az = T.MathUtils.clamp(drag.dx + (drag.x - e.clientX) * 0.006, -limit, limit);
      drag.el = T.MathUtils.clamp(drag.dy + (e.clientY - drag.y) * 0.004, -0.18, 0.43);
    };
    const end = () => {
      drag.id = -1;
    };
    const zoom = (e: WheelEvent) => {
      drag.zoom = T.MathUtils.clamp(drag.zoom * Math.exp(e.deltaY * 0.0007), 0.76, 1.22);
    };
    const reset = () => {
      drag.az = drag.el = 0;
      drag.zoom = 1;
    };
    surface.addEventListener("pointerdown", start);
    surface.addEventListener("wheel", zoom);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    surface.addEventListener("dblclick", reset);
    return () => {
      surface.removeEventListener("pointerdown", start);
      surface.removeEventListener("wheel", zoom);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      surface.removeEventListener("dblclick", reset);
    };
  }, [gl, drag, room, session]);
  useFrame(({ size }, dt) => {
    const { xr, focus } = session.snapshot();
    const music = room === "piano";
    const parent = rig.current!;
    if (xr || gl.xr.isPresenting) {
      parent.position.set(0, music ? 1.365 : 1.55, music ? 1.63 : 2.46);
      drag.first = true;
      return;
    }
    parent.position.set(0, 0, 0);
    const aspect = size.width / size.height,
      narrow = aspect < 0.94;
    const fov = music ? (focus ? 59 : 43) : 40;
    const look = new T.Vector3(
      0,
      music ? (focus ? 1.02 : 0.82) : focus ? 2.05 : 1.48,
      music ? (focus ? 0.8 : 0.26) : -1.9,
    );
    const radius = music ? (focus ? 1.19 : 4.71) : focus ? 4.375 : 8.85;
    const azimuth = focus ? 0 : (music ? 0.96 : 0) + drag.az;
    const elevation = focus ? (music ? 0.462 : 0) : (music ? 0.315 : 0.076) + drag.el;
    const distance = radius * (focus ? 1 : drag.zoom);
    const destination = new T.Vector3()
      .setFromSphericalCoords(distance, Math.PI / 2 - elevation, azimuth)
      .add(look);
    const alpha =
      drag.first || matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-dt * 12);
    lens.position.lerp(destination, alpha);
    drag.look.lerp(look, alpha);
    lens.lookAt(drag.look);
    const minWidth = music ? (focus ? 1.94 : 4.39) : focus ? 6.18 : 8.11;
    const viewH = Math.max(2 * radius * Math.tan((fov * Math.PI) / 360), minWidth / aspect);
    lens.aspect = aspect;
    lens.fov = T.MathUtils.lerp(lens.fov, (Math.atan(viewH / (2 * radius)) * 360) / Math.PI, alpha);
    const offset = narrow ? (music ? 0.11 : 0.087) : focus ? 0.028 : music ? 0.065 : 0.042;
    lens.setViewOffset(size.width, size.height, 0, size.height * offset, size.width, size.height);
    lens.updateProjectionMatrix();
    drag.first = false;
  });
  return (
    <group ref={rig}>
      <primitive object={lens} />
    </group>
  );
}

export default function World({ session, room, avatar }: Props) {
  const gl = useThree((s) => s.gl);
  const light = useRef<T.DirectionalLight>(null);
  const music = room === "piano";
  const set = useMemo(() => hall(music), [music]);
  const { xr } = useSyncExternalStore(session.subscribe, session.snapshot);
  useLayoutEffect(() => {
    const shadow = gl.shadowMap,
      tone = gl.toneMapping,
      sun = light.current!;
    const { enabled, type, autoUpdate } = shadow;
    gl.toneMapping = T.NoToneMapping;
    Object.assign(shadow, { enabled: true, autoUpdate: false, needsUpdate: true, type: T.PCFShadowMap });
    return () => {
      gl.toneMapping = tone;
      Object.assign(shadow, { enabled, type, autoUpdate, needsUpdate: true });
      sun.shadow.dispose();
    };
  }, [gl]);
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
    return () => dispose(set);
  }, [gl, set]);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current > (xr ? 0.18 : music ? 0.08 : 0.18)) {
      gl.shadowMap.needsUpdate = true;
      last.current = clock.elapsedTime;
    }
  });
  return (
    <>
      <Lens session={session} room={room} />
      <Immersive session={session} room={room} />
      <color attach="background" args={["#152141"]} />
      <hemisphereLight args={["#ffeedd", "#f8b5a4", music ? 0.84 : 1.37]} />
      <directionalLight
        ref={light}
        position={[3.5, 5, 3.8]}
        intensity={music ? 1.21 : 1.59}
        color="#ffe1b4"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={0.3}
        shadow-camera-far={18}
        shadow-bias={-0.00035}
        shadow-normalBias={0.012}
      />
      <directionalLight position={[-3, 3, -4]} intensity={1.56} color="#83b8ff" />
      <pointLight position={[-2.81, 2.51, 0.1]} color="#ffac59" intensity={3.86} distance={5} />
      <pointLight position={[2.75, 2, -1]} color="#ff8d4a" intensity={4.5} distance={5} />
      <primitive object={set} />
      {music ? (
        <Suspense fallback={null}>
          <Studio session={session} avatar={avatar} />
        </Suspense>
      ) : (
        <Lecture session={session} />
      )}
    </>
  );
}
