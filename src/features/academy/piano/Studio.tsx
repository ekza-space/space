import { tr } from "../../../i18n";
import { gallery, row, spacing, type Feed } from "./gallery";
import { useSeats } from "../Seats";
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Group, PMREMGenerator } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Academy } from "../session";
import { canvasMap, dispose, halo } from "../kit";
import { GrandBody, Keyboard } from "./GrandPiano";
import { practice, type Practice } from "./practice";
import { engrave, paintScore } from "./score";
import { paintRibbon, ribbonX } from "./ribbon";
import { Pianist } from "./Pianist";

function Stand({ piano }: { piano: Practice }) {
  const { index, free, ribbon, hand, loop, mark } = useSyncExternalStore(piano.subscribe, piano.snapshot);
  const bar = piano.bar,
    piece = piano.piece;
  const score = useMemo(() => (ribbon ? null : engrave(piece, bar)), [piece, bar, ribbon]);
  const paper = useMemo(() => canvasMap(1440, 460), []);
  useLayoutEffect(() => {
    if (!score) paintRibbon(paper.image, piano, ribbonX(piece, piano.currentTick));
    else paintScore(paper.image, score, free ? -1 : piece.rows[index][0]);
    paper.needsUpdate = true;
  }, [index, score, paper, piece, free, piano, hand, loop, mark]);
  useFrame(() => {
    if (ribbon && piano.snapshot().demo) {
      paintRibbon(paper.image, piano, ribbonX(piece, piano.currentTick));
      paper.needsUpdate = true;
    }
  });
  useEffect(() => () => paper.dispose(), [paper]);
  return (
    <group position={[0, 2.442, 1.158]} rotation={[-0.295, 0, 0]}>
      <mesh position={[0, 0, -0.052]}>
        <boxGeometry args={[2.75, 0.97, 0.068]} />
        <meshStandardMaterial color="#20191c" />
      </mesh>
      <mesh position={[0, -0.45, 0.018]}>
        <boxGeometry args={[2.77, 0.035, 0.194]} />
        <meshStandardMaterial metalness={0.8} color="#c78e4c" />
      </mesh>
      <mesh>
        <planeGeometry args={[2.62, 0.837]} />
        <meshBasicMaterial map={paper} toneMapped={false} />
      </mesh>
    </group>
  );
}
function Plaque({
  name,
  number,
  live,
  selected,
  concert,
}: {
  name: string;
  number: number;
  live: boolean;
  selected: boolean;
  concert: boolean;
}) {
  const map = useMemo(() => {
    const image = canvasMap(640, 128),
      c = image.image.getContext("2d") as CanvasRenderingContext2D;
    const accent = concert ? "#b6d7c6" : "#8aefd6";
    c.fillStyle = concert ? "#1f1b18ee" : selected ? "#09524e" : "#111929ed";
    c.beginPath();
    c.roundRect(5, 5, 630, 118, concert ? 12 : 52);
    c.fill();
    c.strokeStyle = live ? accent : "#ffdeb4b0";
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = live ? accent : concert ? "#ebd0a1" : "#ffcb83";
    c.font = "bold 44px system-ui";
    c.fillText(String(number).padStart(2, "0"), 39, 80, 87);
    c.fillStyle = "#fff";
    c.font = "bold 49px system-ui";
    c.fillText(name, 136, 82, live ? 330 : 452);
    if (live) {
      c.fillStyle = accent;
      for (let i = 0; i < 5; i++) {
        const h = [22, 53, 36, 64, 28][i];
        c.fillRect(500 + 18 * i, 64 - h / 2, 10, h);
      }
    }
    image.needsUpdate = true;
    return image;
  }, [name, number, selected, live, concert]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <sprite position={[0, 2.12, 0.48]} scale={[1.59, 0.318, 1]} renderOrder={12}>
      <spriteMaterial map={map} transparent depthWrite={false} depthTest={false} toneMapped={false} />
    </sprite>
  );
}
function ContactShadow() {
  const shadow = useMemo(() => {
    const group = new Group();
    halo(group, [0, 0.005, -0.15], 3.2, 4.4, "#160e08", 0.68, true);
    halo(group, [0, 0.006, 1.43], 1.84, 1.17, "#160e08", 0.75, true);
    return group;
  }, []);
  useEffect(() => () => dispose(shadow), [shadow]);
  return <primitive object={shadow} />;
}

function Station({ x, onVisit, children }: { x: number; onVisit?: () => void; children: ReactNode }) {
  const ref = useRef<Group>(null);
  const initial = useRef(x);
  useFrame((_, dt) => {
    const node = ref.current!;
    if (Math.abs(x - node.position.x) < 0.001 || matchMedia("(prefers-reduced-motion: reduce)").matches)
      node.position.x = x;
    else node.position.x += (x - node.position.x) * (1 - Math.exp(-dt * 9));
  });
  return (
    <group
      ref={ref}
      position-x={initial.current}
      onClick={
        onVisit
          ? (e) => {
              e.stopPropagation();
              if (e.delta < 6) onVisit();
            }
          : undefined
      }
    >
      {children}
    </group>
  );
}
const noop = () => {};
function Visitor({ id, feed }: { id: string; feed: Feed }) {
  const Seat = useSeats();
  const keys = useSyncExternalStore(feed.subscribe, feed.snapshot);
  return (
    <group position-y={0.03} scale={0.49}>
      <GrandBody />
      <Keyboard activeMidis={keys.active.map((n) => n.midi)} hintMidis={[]} onPress={noop} onRelease={noop} />
      {Seat && <Seat id={id} at={[0, 1.14, 3.04]} size={1 / 0.49} piano={feed} />}
    </group>
  );
}
export default function Studio({ session, avatar }: { session: Academy; avatar: string }) {
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  const { focus, xr, roster, listening, sharingPiano } = state;
  const { ids, visible, me, start, center } = row(state);
  const hall = gallery(session);

  // If the player switched halls in XR, the in-world controls can now bind the lazy piano.
  useLayoutEffect(() => {
    if (session.snapshot().xr) session.change({});
  }, [session]);
  const gl = useThree((s) => s.gl),
    scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const original = scene.environment,
      intensity = scene.environmentIntensity;
    const pmrem = new PMREMGenerator(gl),
      room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.026);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.155;
    room.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = original;
      scene.environmentIntensity = intensity;
      env.dispose();
    };
  }, [scene, gl]);
  return (
    <>
      {visible.map((id, i) => {
        const mine = id === me,
          peer = roster?.peers[id],
          selected = id === listening;
        const title = mine ? tr("Вы здесь") : peer?.nickname || tr("Гость");
        return (
          <Station
            key={id || "self"}
            x={(start + i - center) * spacing}
            onVisit={
              focus || xr || selected || (mine && !listening) ? undefined : () => hall.tune(mine ? undefined : id)
            }
          >
            {state.pianoRoom === "conservatory" && <ContactShadow />}
            {!focus && !listening && !xr && ids.length > 1 && (
              <Plaque
                concert={state.pianoRoom === "conservatory"}
                number={start + i + 1}
                name={title}
                selected={selected}
                live={mine ? !!sharingPiano : !!peer?.piano}
              />
            )}
            {mine ? <Local session={session} avatar={avatar} /> : <Visitor id={id} feed={hall.feed(id)} />}
          </Station>
        );
      })}
    </>
  );
}

function Local({ session, avatar }: { session: Academy; avatar: string }) {
  const { focus, xr, listening, pianoRoom } = useSyncExternalStore(session.subscribe, session.snapshot);
  const Seat = useSeats(),
    piano = practice(session);
  const { active, needed, free, reading } = useSyncExternalStore(piano.subscribe, piano.snapshot);
  return (
    <group position={[0, 0.03, 0]} scale={0.49}>
      <GrandBody />
      {(!reading || !focus || xr) && <Stand piano={piano} />}
      <Keyboard
        activeMidis={active.map((n) => n.midi)}
        hintMidis={free || listening ? [] : needed}
        onPress={piano.press}
        onRelease={piano.release}
      />
      {!focus &&
        !xr &&
        (Seat ? (
          <Seat at={[0, 1.14, 3.04]} size={1 / 0.49} piano={piano} />
        ) : (
          <Pianist avatar={avatar} piano={piano} concert={pianoRoom === "conservatory"} />
        ))}
    </group>
  );
}
