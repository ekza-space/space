import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as T from "three";
import { dispose } from "../kit";
import type { Academy } from "../session";
import { useSeats } from "../Seats";
import { flight, windows } from "./session";
import { plot } from "./plot";
import { courier, horizon, observatory, planet, sky, sparks } from "./models";

function Visitors({ session }: { session: Academy }) {
  const Seat = useSeats();
  const { roster } = useSyncExternalStore(session.subscribe, session.snapshot);
  const visitors = Object.keys(roster?.peers ?? {})
    .filter((id) => id !== roster?.id)
    .sort();
  if (!Seat) return null;
  return (
    <>
      {[undefined, ...visitors].slice(0, 3).map((id, i) => (
        <Seat key={id ?? "self"} id={id} at={[0.52 + i * 0.92, 0, 1]} size={1} yaw={-0.42} standing />
      ))}
    </>
  );
}

export default function Orbit({ session }: { session: Academy }) {
  const game = flight(session);
  const set = useThree((s) => s.set),
    get = useThree((s) => s.get);
  const lens = useMemo(() => new T.OrthographicCamera(0, 1, 0, -1, 0.1, 5000), []);
  const deck = useRef<T.Group>(null),
    pulse = useRef<T.Group>(null);
  const pieces = useMemo(
    () => ({
      rocket: courier(),
      planet: planet(),
      sky: sky(),
      base: observatory(),
      land: horizon(),
      burst: sparks(),
    }),
    [],
  );
  const visual = useMemo(
    () => ({ phase: "", t: 0, burst: 0, reduce: matchMedia("(prefers-reduced-motion: reduce)").matches }),
    [],
  );
  useLayoutEffect(() => {
    const { camera, gl } = get();
    const previous = gl.toneMapping;
    gl.toneMapping = T.NoToneMapping;
    lens.position.z = 2000;
    set({ camera: lens });
    return () => {
      set({ camera });
      gl.toneMapping = previous;
    };
  }, [get, set, lens]);
  useLayoutEffect(() => () => Object.values(pieces).forEach(dispose), [pieces]);
  useFrame(({ size }, delta) => {
    const view = windows.get(game);
    if (!view || !deck.current || !pulse.current) return;
    const { left, top, width: w, height: h } = view.getBoundingClientRect();
    if (!w || !h) return;
    if (lens.right !== size.width || lens.bottom !== -size.height) {
      lens.left = 0;
      lens.top = 0;
      lens.right = size.width;
      lens.bottom = -size.height;
      lens.updateProjectionMatrix();
    }
    game.advance(delta);
    const { curve: q, phase, panel } = game.snapshot();
    const { base, at, sx, sy } = plot(q, w, h);
    const { rocket, sky, planet, land, burst } = pieces;
    const t = game.time;
    const [x, y] = at(t);
    if (!panel && game.enabled) {
      visual.t += delta;
      visual.burst += delta;
    }
    if (visual.phase !== phase) {
      visual.phase = phase;
      visual.burst = 0;
    }
    const now = visual.reduce ? 0 : visual.t;
    sky.position.set(0, 0, -900);
    sky.scale.set(size.width, size.height, 1);
    planet.position.set(left + w * 0.836, -top - h * 0.189, -560);
    planet.scale.setScalar(Math.min(h * 0.123, w * 0.085));
    planet.children[0].rotation.y = now * 0.048;
    land.position.set(left, -top - h - 3, -455);
    land.scale.set(w * 0.001, (h - base) * 0.0074, 1);
    const sizeFactor = Math.min(35, w * 0.048, h * 0.069);
    deck.current.position.set(left + w * 0.255, -top - h + sizeFactor * 0.84, 0);
    deck.current.scale.setScalar(sizeFactor);
    deck.current.rotation.x = 0.14;
    const f = (now % 1.48) / 1.48;
    pulse.current.position.set(-0.31, 1.9, 0.26);
    pulse.current.scale.setScalar(phase === "sweep" ? 1 + f * 1.6 : 0.6 + f);
    pulse.current.visible = !visual.reduce && (phase === "first" || phase === "sweep" || phase === "second");
    pulse.current.children.forEach((m, i) => {
      ((m as T.Mesh).material as T.MeshBasicMaterial).opacity = (1 - f) * (0.92 - i * 0.2);
    });
    const shipSize = Math.min(32, Math.max(14, w * 0.037), h * 0.064);
    rocket.position.set(left + x, -top - y, 140);
    rocket.scale.setScalar(shipSize);
    rocket.rotation.z = Math.atan2((2 * q.a * t + q.b) * sy, sx) - Math.PI / 2;
    rocket.rotation.y = Math.sin(now * 1.8) * 0.16;
    rocket.children[rocket.children.length - 2].scale.x = 1.54 + Math.sin(now * 29) * 0.2;
    burst.visible = phase === "hit" && !visual.reduce && visual.burst < 1.6;
    if (burst.visible) {
      burst.position.copy(rocket.position);
      burst.position.y -= 24 * visual.burst ** 2;
      burst.scale.setScalar(shipSize * (0.5 + visual.burst * 1.9));
      burst.rotation.z = visual.burst * 0.56;
      burst.traverse((child) => {
        if (child instanceof T.Mesh) {
          child.material.transparent = true;
          child.material.opacity = Math.max(0, 1.45 - visual.burst);
        }
      });
    }
  });
  return (
    <>
      <color attach="background" args={["#050c21"]} />
      <hemisphereLight args={["#effaff", "#81a6ff", 1.3]} />
      <directionalLight position={[-6, 8, 4]} color="#fff4e3" intensity={2.25} />
      <directionalLight position={[5, 0, -2]} color="#609bff" intensity={1.2} />
      {[pieces.sky, pieces.planet, pieces.land, pieces.rocket, pieces.burst].map((item) => (
        <primitive key={item.uuid} object={item} dispose={null} />
      ))}
      <group ref={deck}>
        <primitive object={pieces.base} dispose={null} />
        <Visitors session={session} />
        <group ref={pulse} rotation-z={-0.66}>
          {[0, 1, 2].map((n) => (
            <mesh key={n}>
              <ringGeometry args={[0.36 + n * 0.32, 0.4 + n * 0.32, 24, 1, Math.PI / 4, Math.PI / 2]} />
              <meshBasicMaterial color="#74fff8" transparent depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
    </>
  );
}
