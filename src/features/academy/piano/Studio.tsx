import { useSeats } from "../Seats";
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PMREMGenerator } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Academy } from "../session";
import { canvasMap } from "../kit";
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
export default function Studio({ session, avatar }: { session: Academy; avatar: string }) {
  const { focus, xr } = useSyncExternalStore(session.subscribe, session.snapshot);
  const Seat = useSeats();
  const piano = practice(session);
  const { active, needed, free, reading } = useSyncExternalStore(piano.subscribe, piano.snapshot);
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
    <group position={[0, 0.03, 0]} scale={0.49}>
      <GrandBody />
      {(!reading || !focus || xr) && <Stand piano={piano} />}
      <Keyboard
        activeMidis={active.map((n) => n.midi)}
        hintMidis={free ? [] : needed}
        onPress={piano.press}
        onRelease={piano.release}
      />
      {!focus &&
        !xr &&
        (Seat ? (
          <Seat at={[0, 1.14, 3.04]} size={1 / 0.49} piano={piano} />
        ) : (
          <Pianist avatar={avatar} piano={piano} />
        ))}
    </group>
  );
}
