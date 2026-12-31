import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { conservatory } from "./piano/conservatory";
import { pavilion } from "./chess/pavilion";
import { lectureTheatre } from "./theatre";
import { orbitHall } from "./hall";
import { dispose } from "./kit";
import type { Academy, Room } from "./session";
import Lecture from "./Lecture";
import Orbit from "./radar/Orbit";
import { Immersive } from "./XR";
const Board = lazy(() => import("./chess/Board"));
const Studio = lazy(() => import("./piano/Studio"));

type Props = { session: Academy; room: Room; avatar: string };
// Shared table coordinates run from White (+Z) to Black (-Z).
// The player looks down the files. A spectator looks along the ranks.
const chessViews = {
  watch: { azimuth: Math.PI / 2, elevation: 0.77, radius: 3.08, width: 3.13, z: 0 },
  seat: { azimuth: 0, elevation: 0.87, radius: 3.39, width: 2.13, z: -0.23 },
  study: { azimuth: 0, elevation: 0.65, radius: 3.61, width: 3.81, z: 0.05 },
};

function Lens({ session, room, extra }: { session: Academy; room: Room; extra: number }) {
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set);
  const lens = useMemo(() => new T.PerspectiveCamera(42, 1, 0.025, 90), []);
  const rig = useRef<T.Group>(null);
  const drag = useMemo(
    () => ({
      id: -1,
      x: 0,
      y: 0,
      dx: 0,
      dy: 0,
      az: 0,
      el: 0,
      zoom: 1,
      enter: room === "chess" && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0,
      first: true,
      walking: false,
      look: new T.Vector3(),
    }),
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
    const wake = () => {
      if (get().frameloop === "demand") get().invalidate();
    };
    const off = session.subscribe(wake);
    const start = (e: PointerEvent) => {
      if (e.button !== 0 || session.snapshot().xr || (room === "chess" && session.match?.snapshot().zoom))
        return;
      if (
        room === "math" &&
        e.clientX > innerWidth * 0.46 &&
        e.clientX < innerWidth * 0.81 &&
        e.clientY > innerHeight * 0.14 &&
        e.clientY < innerHeight * 0.65
      )
        return;
      drag.enter = 0;
      wake();
      drag.id = e.pointerId;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.dx = drag.az;
      drag.dy = drag.el;
    };
    const move = (e: PointerEvent) => {
      if (drag.id !== e.pointerId) return;
      const limit = room === "math" ? 0.5 : room === "chess" && session.match?.walking ? Infinity : Math.PI;
      drag.az = T.MathUtils.clamp(drag.dx + (drag.x - e.clientX) * 0.006, -limit, limit);
      drag.el = T.MathUtils.clamp(
        drag.dy + (e.clientY - drag.y) * 0.004,
        room === "chess" ? -0.55 : room === "math" ? -0.07 : -0.18,
        room === "math" ? 0.31 : 0.43,
      );
      wake();
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === drag.id) drag.id = -1;
    };
    const zoom = (e: WheelEvent) => {
      if (room === "chess" && session.match?.snapshot().zoom) return;
      drag.zoom = T.MathUtils.clamp(
        drag.zoom * Math.exp(e.deltaY * 0.0007),
        0.76,
        room === "math" ? 1.15 : 1.22,
      );
      wake();
    };
    const reset = () => {
      drag.az = drag.el = 0;
      drag.zoom = 1;
      wake();
    };
    surface.addEventListener("pointerdown", start);
    surface.addEventListener("wheel", zoom);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    surface.addEventListener("dblclick", reset);
    return () => {
      off();
      surface.removeEventListener("pointerdown", start);
      surface.removeEventListener("wheel", zoom);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      surface.removeEventListener("dblclick", reset);
    };
  }, [gl, drag, room, session, get]);
  useFrame(({ size, invalidate, frameloop }, dt) => {
    const { xr, focus, roster, listening, pianoRoom } = session.snapshot();
    const music = room === "piano",
      chess = room === "chess";
    const match = chess ? session.match?.snapshot() : undefined;
    const chessView = match?.view;
    const lobby = chessView === "lobby";
    const closeBoard = !!match?.zoom && !focus && !xr;
    const social = chess && !lobby && !focus && !closeBoard && !!roster;
    const tableView = social
      ? chessViews[chessView === "watch" || chessView === "seat" ? chessView : "study"]
      : undefined;
    const audience = focus ? 1 : extra + 1;
    const visiting = music && !!listening && !focus;
    const concert = music && pianoRoom === "conservatory" && !focus;
    const gallery = audience > 1 && !visiting;
    const scale = lobby ? session.match!.hallScale : 1;
    lens.far = 90 * scale;
    const parent = rig.current!;
    parent.rotation.y = 0;
    if (xr || gl.xr.isPresenting) {
      if (lobby) parent.position.set(0, 2.1 * scale, 3.04 * scale);
      else if (chessView === "watch") {
        parent.position.set(1.38, 1.58, 0);
        parent.rotation.y = Math.PI / 2;
      } else if (chess) {
        const opposite = chessView === "seat" && match?.flipped !== (match?.side === "b");
        parent.position.set(0, 1.52, opposite ? -0.91 : 0.91);
        parent.rotation.y = opposite ? Math.PI : 0;
      } else parent.position.set(0, music ? 1.365 : 1.55, music ? 1.63 : 2.46);
      drag.enter = 0;
      drag.first = true;
      return;
    }
    parent.position.set(0, 0, 0);
    const aspect = size.width / size.height,
      narrow = aspect < 0.94;
    const walking = lobby && !!session.match?.walking;
    if (walking !== drag.walking) {
      // The board always opens from its own side. Restore the aisle bearing on return.
      drag.walking = walking;
      drag.az = walking ? session.match!.floor.az : 0;
      drag.el = 0;
      drag.zoom = 1;
      drag.id = -1;
    }
    if (walking) {
      const floor = session.match!.floor;
      drag.enter = 0;
      floor.az = drag.az;
      const pitch = (narrow ? 0.41 : 0.345) + drag.el * 0.68 + floor.lean * 0.43;
      const radius = (narrow ? 4.65 : 4.52) * drag.zoom;
      const x = Math.sin(drag.az),
        z = Math.cos(drag.az);
      // Shorten the boom at the perimeter, keeping the camera above chairs.
      const offset = floor.cameraOffset(radius * Math.cos(pitch));
      const height = 1.16 + radius * Math.sin(pitch);
      lens.position.set(floor.x + x * offset, height, floor.z + z * offset);
      const ahead = Math.min(1.65, offset * 0.45);
      lens.lookAt(floor.x - x * ahead, 1.025, floor.z - z * ahead);
      lens.aspect = aspect;
      lens.fov = narrow ? 73 : 61;
      lens.clearViewOffset();
      lens.updateProjectionMatrix();
      drag.first = true;
      return;
    }
    // Approach the study table once. Interrupt on interaction or reduced motion.
    drag.enter = focus || lobby || closeBoard ? 0 : Math.max(0, drag.enter - Math.min(dt, 0.1) / 1.22);
    const approach = drag.enter * drag.enter * (3 - 2 * drag.enter);
    const compact = narrow && size.height < 725;
    const fov = lobby ? 55 : social ? 42 : chess ? 36 : music ? (focus ? 59 : 43) : focus ? 40 : 43.8;
    const hallFov = gallery ? 46 : visiting ? 56 : 54;
    const look = new T.Vector3(
      0,
      lobby ? 0.57 * scale : chess ? 0.923 : music ? (focus ? 1.02 : 0.82) : focus ? 2.05 : 2.16,
      chess ? 0.05 : music ? (focus ? 0.8 : 0.26) : -1.9,
    );
    if (closeBoard) look.set(0, 0.88, 0);
    if (tableView) look.z = tableView.z;
    if (concert) look.y = gallery ? 1.12 : 1.27;
    const radius = lobby
      ? (focus ? 3.77 : 4.35) * scale
      : chess
        ? focus
          ? compact
            ? 3.15
            : 2.69
          : tableView
            ? tableView.radius + approach * 0.45
            : 2.47 + approach * 0.97
        : music
          ? focus
            ? 1.19
            : visiting
              ? 3.85
              : gallery
                ? audience > 3
                  ? 7.4
                  : 5.68
                : 4.71
          : focus
            ? 4.375
            : 10.1;
    const azimuth =
      focus || closeBoard
        ? 0
        : (music ? (gallery ? 0.09 : visiting ? 0.76 : 0.96) : (tableView?.azimuth ?? 0)) +
          drag.az +
          approach * 0.63;
    const elevation = closeBoard
      ? 1.24
      : lobby
        ? focus
          ? 1.54
          : 0.74 + drag.el * 0.48
        : chess
          ? focus
            ? 1.562
            : (tableView?.elevation ?? (narrow ? 0.94 : 0.81)) + drag.el - approach * 0.58
          : focus
            ? music
              ? 0.462
              : 0
            : concert
              ? (gallery ? 0.26 : visiting ? 0.18 : 0.075) + drag.el
              : (music ? (gallery ? 0.47 : visiting ? 0.405 : 0.315) : 0.101) + drag.el;
    const distance = radius * (focus || closeBoard ? 1 : lobby ? Math.min(1.05, drag.zoom) : drag.zoom);
    const destination = new T.Vector3()
      .setFromSphericalCoords(distance, Math.PI / 2 - elevation, azimuth)
      .add(look);
    const alpha =
      drag.first || matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-dt * 12);
    lens.position.lerp(destination, alpha);
    drag.look.lerp(look, alpha);
    lens.lookAt(drag.look);
    const minWidth = lobby
      ? (narrow ? 4.16 : 6.16) * scale
      : chess
        ? focus
          ? 1.27
          : (tableView?.width ?? 1.55)
        : music
          ? focus
            ? 1.94
            : visiting
              ? 3.5
              : gallery
                ? narrow
                  ? 6.75
                  : audience * 3.12 + 0.98
                : 4.39
          : focus
            ? 6.18
            : 8.25;
    const field = concert ? hallFov : fov;
    const overview = lobby && session.match?.onFloor && focus;
    // Keep every rank between the two HUD bars, including on short phones.
    const short = size.height <= 600 && aspect > 1;
    const upper = short ? 56 : narrow ? 144 : aspect < 1.4 ? 136 : 70;
    const lower = short ? 14 : size.width < 370 ? 202 : narrow ? 165 : 188;
    const boardH = Math.max(
      1.16 / Math.max(0.4, aspect * (short ? 0.54 : 0.97)),
      (1.12 * size.height) / Math.max(170, size.height - upper - lower),
    );
    let viewH = closeBoard
      ? boardH
      : overview
        ? Math.max(10 * scale, (10.45 * scale) / aspect)
        : Math.max(2 * radius * Math.tan((field * Math.PI) / 360), minWidth / aspect);
    // Fit the chalkboard between the two toolbars in landscape, even on a short laptop screen.
    const framed = room === "math" && focus && !narrow;
    const compactHud = size.height <= 530;
    const above = compactHud ? 89 : Math.min(size.width * 0.024, 36) + 108;
    const below = compactHud ? 112 : size.height <= 720 ? 153 : 185;
    if (framed) {
      viewH = Math.max(viewH, (2.49 * size.height) / Math.max(130, size.height - above - below));
    }
    lens.aspect = aspect;
    lens.fov = T.MathUtils.lerp(lens.fov, (Math.atan(viewH / (2 * radius)) * 360) / Math.PI, alpha);
    const offset = lobby
      ? 0.064
      : chess
        ? compact
          ? 0.082
          : narrow
            ? 0.061
            : 0.072
        : narrow
          ? music
            ? 0.11
            : 0.087
          : focus
            ? 0.028
            : music
              ? 0.065
              : 0.042;
    let center = concert && !narrow ? (size.height < 815 ? 0.12 : 0.096) : offset;
    if (tableView === chessViews.seat && !narrow) center = 0.039;
    if (framed) center = (below - above) / (2 * size.height);
    if (closeBoard) center = (lower - upper) / (2 * size.height);
    lens.setViewOffset(size.width, size.height, 0, size.height * center, size.width, size.height);
    lens.updateProjectionMatrix();
    if (
      frameloop === "demand" &&
      (drag.enter > 0 ||
        lens.position.distanceToSquared(destination) > 1e-8 ||
        drag.look.distanceToSquared(look) > 1e-8)
    )
      invalidate();
    drag.first = false;
  });
  return (
    <group ref={rig}>
      <primitive object={lens} />
    </group>
  );
}

const MuseumScene = lazy(() => import("./chess/museum/Scene"));
const TowerArena = lazy(() => import("./duel/Arena"));
export default function World(props: Props) {
  if (props.room === "museum")
    return (
      <Suspense fallback={null}>
        <MuseumScene session={props.session} />
      </Suspense>
    );
  if (props.room === "duel")
    return (
      <Suspense fallback={null}>
        <TowerArena {...props} />
      </Suspense>
    );
  if (props.room === "radar") return <Orbit session={props.session} />;
  return <Classroom {...props} />;
}
function Classroom({ session, room, avatar }: Props) {
  const gl = useThree((s) => s.gl);
  const math = room === "math";
  const span = math ? 7 : 5;
  const light = useRef<T.DirectionalLight>(null);
  const music = room === "piano",
    chess = room === "chess";
  const { xr, roster, pianoRoom } = useSyncExternalStore(session.subscribe, session.snapshot);
  const extra = music && roster?.online ? Math.min(Object.keys(roster.peers).length, 4) : 0;
  const concert = music && pianoRoom === "conservatory";
  const multiple = !concert && extra > 0;
  const set = useMemo(() => {
    if (concert) {
      const room = conservatory();
      room.rotation.y = 0.96;
      return room;
    }
    return chess ? pavilion() : music ? orbitHall(multiple) : lectureTheatre();
  }, [music, chess, multiple, concert]);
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
  useFrame(({ clock }, dt) => {
    const target = chess ? (session.match?.hallScale ?? 1) : 1;
    const alpha = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-dt * 12);
    if (chess && light.current) {
      // Fit all lobby tables, then concentrate the map on the individual pieces.
      const camera = light.current.shadow.camera;
      const span = session.match?.snapshot().view === "lobby" ? target * 5.2 : 1.65;
      if (camera.right !== span) {
        camera.left = camera.bottom = -span;
        camera.right = camera.top = span;
        camera.updateProjectionMatrix();
        gl.shadowMap.needsUpdate = true;
      }
    }
    if (concert) set.rotation.y = T.MathUtils.lerp(set.rotation.y, extra ? 0.09 : 0.96, alpha);
    set.scale.x = T.MathUtils.lerp(set.scale.x, target + extra * (concert ? 0.29 : 0.24), alpha);
    set.scale.y = T.MathUtils.lerp(set.scale.y, target + extra * 0.06, alpha);
    set.scale.z = T.MathUtils.lerp(set.scale.z, target + extra * 0.12, alpha);
    if (clock.elapsedTime - last.current > (xr ? 0.18 : music ? 0.08 : 0.18)) {
      gl.shadowMap.needsUpdate = true;
      last.current = clock.elapsedTime;
    }
  });
  return (
    <>
      <Lens session={session} room={room} extra={extra} />
      <Immersive session={session} room={room} />
      <color attach="background" args={["#152141"]} />
      <hemisphereLight
        args={
          concert
            ? ["#fff6ee", "#cfb496", 0.94]
            : chess
              ? ["#fffbef", "#dbc5aa", 1.53]
              : music
                ? ["#ffeedd", "#f8b5a4", 0.84]
                : ["#fffaf0", "#dbc5ad", 1.56]
        }
      />
      <directionalLight
        ref={light}
        position={
          concert ? [-1.4, 5.5, 6] : chess ? [-12, 20, -16] : math ? [-5.9, 6.45, 3.8] : [3.5, 5, 3.8]
        }
        intensity={concert ? 2.15 : chess ? 2.29 : music ? 1.21 : 2.05}
        color={concert || chess || math ? "#ffeed7" : "#ffe1b4"}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-span}
        shadow-camera-right={span}
        shadow-camera-top={span}
        shadow-camera-bottom={-span}
        shadow-camera-near={0.3}
        shadow-camera-far={chess ? 56 : math ? 24 : 18}
        shadow-bias={-0.00035}
        shadow-normalBias={chess ? 0.0008 : 0.012}
      />
      {chess ? (
        <directionalLight position={[3, 4, 5]} intensity={0.88} color="#f0f7ff" />
      ) : concert ? (
        <directionalLight position={[4, 3, -4]} intensity={0.81} color="#dce8ff" />
      ) : math ? (
        <>
          <directionalLight position={[5, 3, -4]} intensity={0.69} color="#daeaff" />
          {[-4.75, 4.75].map((x) => (
            <pointLight key={x} position={[x, 2.3, -1.26]} color="#ffdfa1" intensity={7} distance={5} />
          ))}
        </>
      ) : (
        <>
          <directionalLight position={[-3, 3, -4]} intensity={1.56} color="#83b8ff" />
          <pointLight position={[-2.81, 2.51, 0.1]} color="#ffac59" intensity={3.86} distance={5} />
          <pointLight position={[2.75, 2, -1]} color="#ff8d4a" intensity={4.5} distance={5} />
        </>
      )}
      <primitive object={set} />
      {chess ? (
        <Suspense fallback={null}>
          <Board session={session} />
        </Suspense>
      ) : music ? (
        <Suspense fallback={null}>
          <Studio session={session} avatar={avatar} />
        </Suspense>
      ) : (
        <Lecture session={session} />
      )}
    </>
  );
}
