import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import type { Move, Square } from "chess.js";
import * as T from "three";
import { Kit, dispose, type XYZ } from "../kit";
import type { Academy } from "../session";
import { armchair } from "./joinery";
import { prototypes } from "./pieces";
import { cell, top, labels, table } from "./table";
import { match, type Match } from "./match";
import { useSeats } from "../Seats";
import { Lounge } from "./Lounge";
import { study, Study } from "./study";
import type { Path } from "./stories";

const files = "abcdefgh";
const flat: XYZ = [-Math.PI / 2, 0, 0];
const mint = "#60ffdf",
  gold = "#ffb238",
  rose = "#ff5661";

function point(square: Square, flip: boolean, y = 0): XYZ {
  const sign = flip ? -1 : 1;
  return [(files.indexOf(square[0]) - 3.5) * sign, y, (4.5 - Number(square[1])) * sign];
}
function squareAt(uv: T.Vector2, flip: boolean) {
  const file = Math.min(7, Math.floor(uv.x * 8)),
    rank = Math.min(7, Math.floor(uv.y * 8));
  return (files[flip ? 7 - file : file] + (flip ? 8 - rank : rank + 1)) as Square;
}
function markings(chess: Study | Match) {
  const { selected, flipped, options, mode, hint } = chess.snapshot();
  const k = new Kit(),
    { move, check } = chess.position;
  function tile(square: Square, color: string) {
    const [x, , z] = point(square, flipped);
    for (const s of [-1, 1]) {
      k.box([x + s * 0.441, 0.017, z], [0.045, 0.012, 0.929], color, undefined, 2);
      k.box([x, 0.017, z + s * 0.441], [0.929, 0.012, 0.045], color, undefined, 2);
    }
  }
  function arch([a, b]: Path, color: string) {
    const first = new T.Vector3(...point(a, flipped, 0.26)),
      last = new T.Vector3(...point(b, flipped, 0.085));
    const span = first.distanceTo(last);
    const mid = first.clone().lerp(last, 0.5);
    mid.y = 0.89 + span * 0.245;
    const curve = new T.QuadraticBezierCurve3(first, mid, last);
    k.add(new T.TubeGeometry(curve, 36, 0.032, 8, false), color, [0, 0, 0], undefined, 2);
    const head = curve.getPointAt(1 - 0.25 / (span + 1));
    k.bar(head.toArray(), last.toArray(), 0.003, color, 0.107, 12, 2);
    k.ring(point(b, flipped, 0.043), 0.37, 0.032, color, flat, 2);
  }
  if (move && mode !== "puzzle" && mode !== "guess") {
    tile(move.from, gold);
    tile(move.to, gold);
  }
  if (check) tile(check, rose);
  if (selected) {
    tile(selected, mint);
    for (const sq of new Set(options.map((o) => o.to))) {
      const target = point(sq, flipped, 0.032);
      if (options.some((m) => m.to === sq && m.captured)) {
        k.ring(target, 0.409, 0.04, rose, flat, 2);
      } else {
        k.cyl(target, 0.139, 0.029, "#124849", 0.139, 24, 2);
        k.cyl(point(sq, flipped, 0.05), 0.1, 0.014, mint, 0.1, 24, 2);
      }
    }
  }
  if (!(chess instanceof Study)) return k.finish();
  if (mode === "solved") {
    const paths = chess.story.lines;
    paths.forEach((path, i) => arch(path, i === paths.length - 1 ? rose : mint));
  } else if (hint === 2 && chess.next) arch([chess.next.from, chess.next.to], gold);
  else if (
    (mode === "replay" ||
      mode === "reply" ||
      mode === "found" ||
      (mode === "puzzle" && chess.snapshot().ply === chess.end - 1 && !selected)) &&
    move
  )
    arch([move.from, move.to], gold);
  return k.finish();
}
function origin(move: Move, square: Square, reverse: boolean): Square | undefined {
  if (square === (reverse ? move.from : move.to)) return reverse ? move.to : move.from;
  if (!move.isKingsideCastle() && !move.isQueensideCastle()) return;
  const [start, end] = move.isKingsideCastle() ? ["h", "f"] : ["a", "d"];
  const rank = move.from[1];
  if (square === (reverse ? start : end) + rank) return ((reverse ? end : start) + rank) as Square;
}
function Figure({
  source,
  model,
  square,
  flip,
  selected,
  chess,
}: {
  source?: Square;
  model: T.Object3D;
  square: Square;
  flip: boolean;
  selected: boolean;
  chess: Study | Match;
}) {
  const ref = useRef<T.Group>(null),
    motion = useRef({ elapsed: 1, source: square });
  const dest = point(square, flip);
  const piece = useMemo(() => {
    const root = model.clone();
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.userData.activate = () => chess.pick(square);
      // A piece crossing the next target mid-animation must not intercept
      // a pointer or a controller ray aimed at the square underneath it.
      const intersect = o.raycast.bind(o);
      o.raycast = (ray, hits) => {
        if (motion.current.elapsed === 1) intersect(ray, hits);
      };
    });
    return root;
  }, [model, square, chess]);
  useLayoutEffect(() => {
    if (source && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      motion.current = { source, elapsed: 0 };
    }
  }, [source, flip, square]);
  useFrame(({ gl, frameloop, invalidate }, dt) => {
    if (motion.current.elapsed < 1) gl.shadowMap.needsUpdate = true;
    const m = motion.current;
    // A demand-rendered board may have spent minutes on its last frame.
    m.elapsed = Math.min(1, m.elapsed + (frameloop === "demand" ? Math.min(dt, 0.1) : dt) / 0.48);
    if (frameloop === "demand" && m.elapsed < 1) invalidate();
    const t = m.elapsed,
      u = t * t * (3 - 2 * t);
    const start = point(m.source, flip);
    const p = ref.current!.position;
    p.x = T.MathUtils.lerp(start[0], dest[0], u);
    p.z = T.MathUtils.lerp(start[2], dest[2], u);
    p.y = (1 - t) * t * (model.userData.code[1] === "n" ? 4.7 : 1.04) + (selected ? 0.119 : 0);
  });
  return (
    <group ref={ref} position={dest} rotation={[0, flip ? Math.PI : 0, 0]}>
      <primitive
        object={piece}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta < 6) chess.pick(square);
        }}
      />
      <mesh rotation={flat} position={[0, 0.009, 0]}>
        <circleGeometry args={[model.userData.code[1] === "p" ? 0.32 : 0.394, 28]} />
        <meshBasicMaterial color="#26152b" transparent opacity={0.35} depthWrite={false} />
      </mesh>
    </group>
  );
}
export default function Board({ session }: { session: Academy }) {
  const duel = match(session);
  const { view } = useSyncExternalStore(duel.subscribe, duel.snapshot);
  useEffect(() => duel.close, [duel]);
  if (view === "lobby") return <Lounge match={duel} session={session} />;
  return <Table key={view} chess={view === "study" ? study(session) : duel} session={session} />;
}
function Chairs({ session, duel }: { session: Academy; duel: Match }) {
  const Seat = useSeats();
  const { focus, xr, roster } = session.snapshot();
  const { table, flipped } = duel.snapshot();
  const seats = useRef<(T.Group | null)[]>([]);
  useFrame(({ camera }) => {
    // When looking over a player's shoulder, keep the near head clear of
    // the back rank. Both seats reappear when orbiting to the side.
    const { x, z } = camera.position;
    seats.current.forEach((seat) => {
      if (seat) seat.visible = xr || Math.sign(seat.position.z) * z < Math.abs(x) * 0.9;
    });
  });
  const chair = useMemo(() => {
    const k = new Kit();
    armchair(k);
    const model = k.finish();
    return [model, model.clone()];
  }, []);
  useEffect(() => () => dispose(chair[0]), [chair]);
  if (!Seat || focus || (duel.snapshot().zoom && !xr)) return null;
  const players = table ? (flipped ? [table.black, table.white] : [table.white, table.black]) : [undefined];
  return (
    <>
      {players.map((player, i) => {
        if (player === null || (xr && (!player || player.id === roster?.id))) return null;
        const sign = i === 0 ? 1 : -1;
        return (
          <group
            key={i}
            ref={(node) => {
              seats.current[i] = node;
            }}
            position={[0, 0, 1.085 * sign]}
            rotation-y={i * Math.PI}
          >
            <primitive object={chair[i]} />
            <Seat at={[0, 0.55, 0]} id={player?.id} size={0.88} />
          </group>
        );
      })}
    </>
  );
}
export function Table({ session, chess, museum = false }: { session: Academy; chess: Study | Match; museum?: boolean }) {
  const state = useSyncExternalStore<ReturnType<(Study | Match)["snapshot"]>>(
    chess.subscribe,
    chess.snapshot,
  );
  const gl = useThree((r) => r.gl);
  const invalidate = useThree((r) => r.invalidate);
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [state, gl, invalidate]);
  const { selected, ply, mode, flipped, blind, playing } = state;
  const furniture = useMemo(table, []);
  const squares = useMemo(() => labels(flipped), [flipped]);
  const set = useMemo(prototypes, []);
  const marks = useMemo(() => markings(chess), [chess, state]);
  useEffect(
    () => () => {
      dispose(furniture);
      dispose(set);
    },
    [furniture, set],
  );
  useEffect(() => () => squares.dispose(), [squares]);
  useEffect(() => () => dispose(marks), [marks]);
  const frames = chess instanceof Study ? chess.frames : undefined;
  const previous = useRef({ ply, frames });
  const was = previous.current;
  const diff = frames === was.frames ? ply - was.ply : 0;
  const transition = diff === 1 ? chess.position.move : diff === -1 ? frames?.[was.ply]?.move : undefined;
  useLayoutEffect(() => {
    previous.current = { ply, frames };
  }, [ply, frames]);
  useLayoutEffect(() => {
    if (session.snapshot().xr) session.change({});
    if (chess instanceof Study) return chess.pause;
  }, [session, chess]);
  useEffect(() => {
    if (!(chess instanceof Study) || (mode !== "reply" && !playing)) return;
    const timer = setTimeout(chess.advance, mode === "reply" ? 1700 : 1450);
    return () => clearTimeout(timer);
  }, [chess, ply, mode, playing]);
  const activate = (uv: T.Vector2) => chess.pick(squareAt(uv, flipped));
  return (
    <>
      {!museum && session.snapshot().roster && <Chairs session={session} duel={match(session)} />}
      <group position={[0, top, 0]} scale={cell}>
        <primitive object={furniture} />
        <pointLight position={[-5.86, 1.94, -2.36]} color="#ffba72" intensity={0.41} distance={1.04} />
        <mesh rotation={flat} position={[0, 0.003, 0]}>
          <planeGeometry args={[9.2, 9.2]} />
          <meshBasicMaterial map={squares} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh
          position={[0, 0.005, 0]}
          rotation={flat}
          userData={{ activate }}
          onClick={(e) => {
            e.stopPropagation();
            if (e.uv && e.delta < 6) activate(e.uv);
          }}
        >
          <planeGeometry args={[8, 8]} />
          <meshBasicMaterial depthWrite={false} colorWrite={false} />
        </mesh>
        {!blind && (
          <>
            <primitive object={marks} />
            {chess.position.board
              .flat()
              .map(
                (p) =>
                  p && (
                    <Figure
                      key={p.square + p.type + p.color}
                      square={p.square}
                      model={set.children.find((o) => o.userData.code === p.color + p.type)!}
                      source={transition && origin(transition, p.square, diff < 0)}
                      selected={selected === p.square}
                      flip={flipped}
                      chess={chess}
                    />
                  ),
              )}
          </>
        )}
      </group>
    </>
  );
}
