import { tr } from "../../../i18n";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Chess } from "chess.js";
import * as T from "three";
import { canvasMap, dispose, Kit, type XYZ } from "../kit";
import { useSeats } from "../Seats";
import type { Academy } from "../session";
import type { Match, Table } from "./match";

const flat: XYZ = [-Math.PI / 2, 0, 0];
const mint = "#70f5cf",
  gold = "#ffca78",
  lilac = "#d8c3ff";
function furniture(white: boolean, black: boolean, color: string) {
  const k = new Kit();
  k.cyl([0, 0.045, 0], 1.22, 0.04, "#203547", 1.24, 48);
  k.ring([0, 0.07, 0], 1.18, 0.014, color, flat, 2);
  k.cyl([0, 0.1, 0], 0.41, 0.08, "#bc7946", 0.45, 24, 1);
  k.cyl([0, 0.4, 0], 0.14, 0.55, "#5c3229", 0.25, 24);
  k.cyl([0, 0.68, 0], 0.82, 0.11, "#56332f", 0.74, 36);
  k.cyl([0, 0.743, 0], 0.82, 0.025, gold, 0.82, 36, 1);
  k.cyl([0, 0.768, 0], 0.79, 0.035, "#113e42", 0.79, 36);
  k.box([0, 0.798, 0], [1.06, 0.046, 1.06], "#c3915e");
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++)
      k.box(
        [(i - 3.5) * 0.125, 0.825, (j - 3.5) * 0.125],
        [0.125, 0.015, 0.125],
        (i + j) % 2 ? "#23515d" : "#f5cb91",
      );
  for (const s of [-1, 1]) {
    const x = s * 1.01,
      shell = s < 0 ? "#bc91ff" : "#75edd6";
    k.cyl([x, 0.234, 0], 0.09, 0.365, "#4f2e25", 0.13, 12);
    k.cyl([x, 0.424, 0], 0.25, 0.1, "#983f37", 0.24, 20);
    k.box([s * 1.214, 0.628, 0], [0.083, 0.47, 0.424], "#823e31", [0, 0, -s * 0.135]);
    k.box([s * 1.24, 0.853, 0], [0.095, 0.035, 0.455], gold);
    if (!(s === 1 ? white : black)) continue;
    // Small seated pilots, with opposite visor colours for the two seats.
    k.ball([x, 0.7, 0], [0.192, 0.254, 0.212], shell, 2, 1);
    k.ball([x, 1.064, 0], [0.248, 0.242, 0.248], "#efe7dc", 2, 1);
    k.ball([x - s * 0.146, 1.068, 0], [0.149, 0.128, 0.213], "#152435", 2, 1);
    for (const z of [-1, 1]) {
      k.ball([x - s * 0.27, 1.072, z * 0.077], [0.024, 0.048, 0.024], shell, 1, 2);
      k.ball([x, 0.762, z * 0.204], [0.082, 0.09, 0.09], shell);
      k.bar([x, 0.762, z * 0.204], [x - s * 0.227, 0.86, z * 0.196], 0.072, shell);
      k.ball([x - s * 0.278, 0.872, z * 0.194], [0.098, 0.089, 0.092], "#f6eddc");
      k.bar([x, 0.56, z * 0.1], [x - s * 0.241, 0.56, z * 0.1], 0.078, shell);
      k.bar([x - s * 0.241, 0.56, z * 0.1], [x - s * 0.241, 0.277, z * 0.1], 0.079, "#302d46");
    }
  }
  return k.finish();
}

function pieces(fen?: string) {
  const k = new Kit();
  for (const p of new Chess(fen).board().flat()) {
    if (!p) continue;
    const c = p.color === "w" ? "#ffeac7" : "#241934";
    const x = (4.5 - Number(p.square[1])) * 0.125,
      z = (3.5 - "abcdefgh".indexOf(p.square[0])) * 0.125;
    const h = { p: 0.086, n: 0.12, r: 0.117, b: 0.142, q: 0.16, k: 0.185 }[p.type];
    k.cyl([x, 0.846, z], 0.05, 0.021, c, 0.052, 8);
    k.cyl([x, 0.853 + h * 0.5, z], 0.022, h, c, 0.044, 8);
    if (p.type === "r") k.cyl([x, 0.844 + h, z], 0.043, 0.044, c, 0.04, 8);
    else k.ball([x, 0.85 + h, z], [0.037, 0.04, 0.037], c, 0);
    if (p.type === "k") {
      k.box([x, 0.905 + h, z], [0.015, 0.063, 0.015], gold);
      k.box([x, 0.917 + h, z], [0.058, 0.015, 0.015], gold);
    }
  }
  return k.finish();
}
function Pod({
  table,
  match,
  x,
  z,
  size,
  detailed,
  slot,
}: {
  slot?: number;
  detailed: boolean;
  table?: Table;
  match: Match;
  x: number;
  z: number;
  size: number;
}) {
  const ref = useRef<T.Group>(null),
    id = table?.id ?? 0;
  const walking = slot !== undefined;
  const overhead = walking && !match.walking;
  const nearby = walking && !overhead && match.snapshot().nearby === slot;
  const color = nearby ? "#ffefad" : table?.result ? lilac : table?.black ? gold : mint;
  const occupied = !!table?.white,
    full = !!table?.black;
  const Provider = useSeats();
  const Seat = detailed ? Provider : null;
  const scene = useMemo(
    () => furniture(!Seat && occupied, !Seat && full, color),
    [Seat, occupied, full, color],
  );
  const board = useMemo(() => pieces(table?.fen), [table?.fen]);
  const title = !id
    ? tr("+ Новый стол")
    : "№ " + id + "  ·  " + (table?.result ? tr("Итог") : full ? tr("Смотреть") : tr("Сесть"));
  const names = walking && table ? [table.white?.name, table.black?.name].filter(Boolean).join("  ·  ") : "";
  const tag = useMemo(() => {
    const map = canvasMap(512, names ? 202 : 120),
      ctx = map.image.getContext("2d")!;
    ctx.fillStyle = "#101928";
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(6, 6, 500, names ? 190 : 108, names ? 37 : 52);
    ctx.fill();
    ctx.stroke();
    ctx.font = "bold 54px system-ui";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 256, 57, 466);
    if (names) {
      ctx.font = "600 48px system-ui";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(names, 256, 139, 460);
    }
    return map;
  }, [title, color, names]);
  const cursor = useMemo(() => ({ activate: () => match.open(id, slot) }), [match, id, slot]);
  useEffect(() => () => dispose(scene), [scene]);
  useEffect(() => () => dispose(board), [board]);
  useEffect(() => () => tag.dispose(), [tag]);
  useFrame((_, dt) => {
    if (walking) return;
    const g = ref.current!,
      a = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-9 * dt);
    g.position.x += (x - g.position.x) * a;
    g.position.z += (z - g.position.z) * a;
    g.scale.setScalar(g.scale.x + (size - g.scale.x) * a);
  });
  return (
    <group
      ref={ref}
      scale={walking ? 1 : 0.001}
      position={walking ? [x, 0.024, z] : [0, 0.014, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta < 6) cursor.activate();
      }}
    >
      <primitive object={scene} />
      <primitive object={board} />
      {Seat && table?.white && (
        <Seat id={table.white.id} at={[1.01, 0.54, 0]} yaw={Math.PI / 2} size={0.86} />
      )}
      {Seat && table?.black && (
        <Seat id={table.black.id} at={[-1.01, 0.54, 0]} yaw={-Math.PI / 2} size={0.86} />
      )}
      <mesh userData={cursor} position={[0, 0.62, 0]}>
        <boxGeometry args={[2.52, 1.35, 1.9]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <sprite
        position={walking && !overhead ? [0, names ? 2.12 : 1.75, 0] : [0, 0.37, 1.035]}
        scale={[1.77, names ? 0.7 : 0.415, 1]}
        userData={cursor}
      >
        <spriteMaterial map={tag} depthTest={walking && !overhead} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}
export function Lounge({ match, session }: { match: Match; session: Academy }) {
  const Seat = useSeats();
  const { roster, xr, focus } = session.snapshot();
  const { tables, limit, status } = match.snapshot(),
    portrait = useThree((r) => r.size.width < r.size.height * 0.9);
  if (match.onFloor) {
    return (
      <group name="club-floor">
        {match.floor.plan.desks.map(({ slot, x, z, table }) => (
          <Pod
            key={slot}
            match={match}
            slot={slot}
            table={table}
            x={x}
            z={z}
            size={1}
            detailed={slot < 4 || match.snapshot().nearby === slot}
          />
        ))}
      </group>
    );
  }
  const desks: (Table | undefined)[] = [...tables];
  if (status === "ready" && tables.length < limit) desks.push(undefined);
  const count = desks.length;
  const seated = new Set(tables.flatMap((t) => [t.white?.id, t.black?.id]));
  const visitors = Object.keys(roster?.peers ?? {})
    .filter((id) => id !== roster?.id && !seated.has(id))
    .sort();
  const waiting = xr ? visitors : [undefined, ...visitors];
  if (!count) return Seat && !xr ? <Seat at={[0, 0, 0]} yaw={Math.PI * 0.78} standing /> : null;
  const cols = Math.min(
      count,
      portrait ? Math.round(Math.sqrt(count * 0.69)) : count === 3 ? 3 : Math.round(Math.sqrt(count * 1.41)),
    ),
    rows = Math.ceil(count / cols);
  const size =
    match.hallScale *
    Math.min(1.29, (portrait ? 3.5 : 5.74) / (2.88 * cols), (portrait ? 4.7 : 3.35) / (2.73 * rows));
  return (
    <group>
      {Seat &&
        !focus &&
        waiting.slice(0, 4).map((id, i) => {
          const sign = i % 2 === 0 ? -1 : 1;
          const across = portrait ? 1.38 : cols > 1 ? 2.51 : 2.24;
          return (
            <Seat
              key={id ?? "self"}
              id={id}
              at={[sign * across * match.hallScale, 0, (0.72 - Math.floor(i / 2) * 1.25) * match.hallScale]}
              size={0.84 * Math.min(size, 1)}
              yaw={sign * 1.21}
              standing
            />
          );
        })}
      {desks.map((t, i) => {
        const row = Math.floor(i / cols),
          width = Math.min(count - row * cols, cols);
        return (
          <Pod
            key={t?.id ?? 0}
            match={match}
            // Cap the number of simultaneous skeletons in the overview.
            // Opening any table always shows both full avatars.
            detailed={i < 4}
            table={t}
            size={size}
            x={((i % cols) - (width - 1) / 2) * 2.88 * size}
            z={(row - (rows - 1) / 2) * 2.73 * size - 0.22 * match.hallScale}
          />
        );
      })}
    </group>
  );
}
