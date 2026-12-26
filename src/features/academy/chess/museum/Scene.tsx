import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { dispose } from "../../kit";
import { useSeats } from "../../Seats";
import type { Academy } from "../../session";
import { Table } from "../Board";
import { exhibits, museum, type Museum } from "./museum";
import { angle, hall } from "./hall";

function Lens({ m }: { m: Museum }) {
  const get = useThree((r) => r.get),
    set = useThree((r) => r.set);
  const camera = useMemo(() => new T.PerspectiveCamera(51, 1, 0.025, 80), []);
  const drag = useMemo(
    () => ({
      id: -1,
      x: 0,
      y: 0,
      yaw: 0,
      tilt: 1,
      zoom: 1,
      a: angle(m.snapshot().index),
      still: matchMedia("(prefers-reduced-motion: reduce)").matches,
    }),
    [m],
  );
  useLayoutEffect(() => {
    const { camera: previous, gl, invalidate } = get();
    const surface = gl.domElement;
    set({ camera });
    const off = m.subscribe(invalidate);
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      drag.id = e.pointerId;
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (drag.id !== e.pointerId || m.snapshot().page !== "viewer") return;
      drag.yaw -= (e.clientX - drag.x) * 0.008;
      drag.tilt = T.MathUtils.clamp(drag.tilt + (e.clientY - drag.y) * 0.006, 0.25, 1.56);
      drag.x = e.clientX;
      drag.y = e.clientY;
      invalidate();
    };
    const up = (e: PointerEvent) => {
      if (drag.id !== e.pointerId) return;
      drag.id = -1;
      const dx = e.clientX - drag.x;
      if (m.snapshot().page === "gallery" && Math.abs(dx) > 44) m.select(m.snapshot().index - Math.sign(dx));
    };
    const zoom = (e: WheelEvent) => {
      if (m.snapshot().page !== "viewer") return;
      drag.zoom = T.MathUtils.clamp(drag.zoom * Math.exp(e.deltaY * 0.001), 0.75, 1.6);
      invalidate();
    };
    surface.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    surface.addEventListener("wheel", zoom);
    return () => {
      off();
      set({ camera: previous });
      surface.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      surface.removeEventListener("wheel", zoom);
    };
  }, [m, camera, drag, get, set]);
  useFrame(({ size: { width: w, height: h }, invalidate }, dt) => {
    const { index, page, screen } = m.snapshot();
    const portrait = w < 760 && h > w;
    if (page === "viewer") {
      const panel = portrait ? 0 : Math.min(w * 0.395, 386);
      const bottom = portrait ? Math.min(h * 0.45, 318) : 0;
      const span = Math.min(h - bottom - 40, w - panel);
      const r = (0.36 + (1.54 * h) / Math.max(1, span)) * drag.zoom * (screen ? 1.19 : 1);
      const tilt = screen ? Math.max(0.25, drag.tilt - 0.24) : drag.tilt;
      const d = r * Math.cos(tilt);
      camera.position.set(Math.sin(drag.yaw) * d, 0.907 + r * Math.sin(tilt), Math.cos(drag.yaw) * d);
      camera.lookAt(0, 0.907, 0);
      camera.fov = 49;
      camera.setViewOffset(w, h, panel / 2, bottom / 2 - 12 - (screen ? span * 0.056 : 0), w, h);
    } else {
      const target = angle(index);
      drag.a = drag.still ? target : T.MathUtils.damp(drag.a, target, 7, Math.min(dt, 0.1));
      if (Math.abs(drag.a - target) > 0.0005) invalidate();
      camera.position.set(0, 1.68, 0);
      camera.lookAt(Math.sin(drag.a) * 5.75, 1.17, -Math.cos(drag.a) * 5.75);
      camera.fov = portrait ? 62 : h < 570 ? 61 : 53;
      camera.setViewOffset(w, h, 0, portrait ? h * 0.04 : h < 570 ? h * 0.067 : 0, w, h);
    }
  });
  return null;
}

function Audience({ session }: { session: Academy }) {
  const Seat = useSeats();
  const { roster } = useSyncExternalStore(session.subscribe, session.snapshot);
  const { page, screen, index } = museum(session).snapshot();
  const seated = page === "viewer";
  const audience = useRef<T.Group>(null);
  useFrame(({ camera }) => {
    if (!audience.current) return;
    const { x, z } = camera.position;
    for (const child of audience.current.children) {
      // A friend standing between the lens and the pieces would hide the board.
      const pos = child.position;
      child.visible = !seated || pos.x * x + pos.z * z < 0.45 * Math.hypot(x, z);
    }
  });
  if (!Seat || !roster) return null;
  const guests =
    screen?.members ??
    (seated
      ? []
      : [
          roster.id,
          ...Object.keys(roster.peers)
            .filter((id) => id !== roster.id)
            .sort(),
        ].slice(0, 10));
  return (
    <group ref={audience}>
      {guests.map((id, i) => {
        const sign = i % 2 ? 1 : -1;
        const row = Math.floor(i / 2);
        const x = sign * (seated ? 0.49 + (row % 3) * 0.69 : 1.55 + row * 0.36);
        const z = seated ? -1.22 - Math.floor(row / 3) * 0.9 : -2.7 + row * 0.7;
        const a = seated ? 0 : angle(index);
        return (
          <Seat
            key={id ?? "self"}
            id={id === roster.id ? undefined : id}
            at={[x * Math.cos(a) - z * Math.sin(a), 0, z * Math.cos(a) + x * Math.sin(a)]}
            yaw={seated ? Math.atan2(x, z) : Math.atan2(x, z + 5.75) - a}
            size={seated ? 0.87 : 0.91}
            standing
            label
          />
        );
      })}
    </group>
  );
}

export default function Scene({ session }: { session: Academy }) {
  const m = museum(session);
  const { index, page } = useSyncExternalStore(m.subscribe, m.snapshot);
  const room = useMemo(hall, []);
  useEffect(() => () => dispose(room), [room]);
  const a = angle(index);
  const view = page === "viewer";
  return (
    <>
      <color attach="background" args={["#0c182b"]} />
      <Lens m={m} />
      <hemisphereLight args={["#d2e8ff", "#649291", 1.3]} />
      <directionalLight
        position={[3, 7, 4]}
        color="#fff4dd"
        intensity={1.73}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2}
        shadow-camera-bottom={-2}
        shadow-bias={-0.0002}
      />
      <pointLight
        position={view ? [0, 3, -1] : [Math.sin(a) * 3.95, 3.8, -Math.cos(a) * 3.95]}
        intensity={view ? 5 : 12}
        distance={7}
        color="#ffdcaa"
      />
      <pointLight
        position={[Math.sin(a) * 6.52, 2.4, -Math.cos(a) * 6.52]}
        intensity={5}
        distance={3}
        color="#37eed8"
      />
      <primitive object={room} />
      {page === "gallery" &&
        exhibits.map(({ game }, i) => (
          <mesh
            key={game.id}
            rotation-y={-angle(i)}
            position={[Math.sin(angle(i)) * 5.75, 1.8, -Math.cos(angle(i)) * 5.75]}
            onClick={(e) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              if (index === i) m.view();
              else m.select(i);
            }}
          >
            <boxGeometry args={[2.8, 3.6, 2.2]} />
            <meshBasicMaterial colorWrite={false} depthWrite={false} />
          </mesh>
        ))}
      {view && <Table session={session} chess={m.study} museum />}
      <Audience session={session} />
    </>
  );
}
