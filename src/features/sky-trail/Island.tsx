import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, ExtrudeGeometry, Group, InstancedMesh, Object3D, Shape } from "three";
import { RoundedBox } from "@react-three/drei";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { center, FINISH, GAP, START, STARTER, TILE, tileAt } from "./model";

type Part = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, yaw?: number, roll?: number];
type Kind = "block" | "rock" | "ball" | "pole" | "cone" | "gem" | "slab" | "star" | "hole" | "mark";
const surfaces = {
  grass: ["#87dc74", "#47a178"], path: ["#ffce82", "#c77349"], ice: ["#73e7ff", "#368dca"],
};

// Group by shape, not by cell. A full board takes the same number of
// draw calls as the starter, including the distant lobby miniature.
function partsFor(board: string, edit: boolean, collected: number[]) {
  const parts: Record<Kind, Part[]> = {
    block: [], rock: [], ball: [], pole: [], cone: [], gem: [], slab: [], star: [], hole: [], mark: [],
  };
  for (let i = 0; i < board.length; i++) {
    const tile = tileAt(board, i);
    const [x, y, z] = center(i, tile?.height);
    const put = (kind: Kind, sx: number, sy: number, sz: number, w: number, h: number, d: number, color: string, yaw = 0, roll = 0) =>
      parts[kind].push([x + sx, y + sy, z + sz, w, h, d, color, yaw, roll]);
    if (!tile) {
      if (edit) {
        put("hole", 0, -.18, 0, 3.83, .21, 3.83, "#5964ad");
        put("mark", 0, -.052, 0, .52, .016, .085, "#b3bff6");
        put("mark", 0, -.052, 0, .085, .016, .52, "#b3bff6");
      }
      continue;
    }
    const { item, surface } = tile;
    const start = i === START, end = i === FINISH;
    const [top, edge] = start ? ["#52f9d6", "#1ab7be"] : end ? ["#ffbe6e", "#e57852"] : surfaces[surface];
    const soil = 1.15 + y;
    put("block", 0, -.29, 0, TILE - .035, .58, TILE - .035, top);
    put("block", 0, -.68, 0, 3.88, .52, 3.88, edge);
    put("rock", 0, -.84 - soil / 2, 0, 3.72, soil, 3.72, i % 2 ? "#6862a4" : "#5c5998");
    put("gem", -.57, -1.9 - soil, .13, 1.64, 1.35 + (i % 4) * .29, 1.73, "#574784", i);
    put("gem", 1.04, -1.38 - soil, .89, .63, .96, .68, i % 3 ? "#8f78dc" : "#45c7e0");
    if (start) {
      for (const dir of [-1, 1]) {
        put("slab", .47 * dir, .03, -.38, .42, .065, 1.7, "#115f80", .71 * dir);
        put("slab", .47 * dir, .03, .51, .42, .065, 1.7, "#ffffff", .71 * dir);
      }
    } else if (end) {
      for (const dir of [-1, 1]) {
        put("block", dir * 1.43, .44, .07, .62, .88, .84, "#704b90");
        put("ball", dir * 1.43, .97, .07, .39, .39, .39, "#fff48b");
      }
    } else if (item === "star" && !collected.includes(i)) {
      const size = edit ? .94 : .72;
      put("star", 0, edit ? 1 : 1.55, 0, size, size, size, "#ffce25");
    } else if (item === "pine" || item === "bloom") {
      const pine = item === "pine";
      put("pole", 0, .75, 0, .47, 1.5, .47, "#854963");
      if (pine) {
        put("cone", 0, 1.63, 0, 2.66, 1.95, 2.66, "#139684", .11);
        put("cone", 0, 2.38, 0, 2.18, 1.85, 2.18, "#28c494", .58);
        put("cone", 0, 3.04, 0, 1.52, 1.67, 1.52, "#86f1ae", .22);
      } else {
        put("ball", -.55, 1.93, .24, 1.04, .98, .93, "#f878aa");
        put("ball", .65, 2.16, .04, 1, 1.05, .9, "#ff9abd");
        put("ball", -.14, 2.78, -.16, 1.09, 1, 1.07, "#ffbdd4");
        put("ball", .03, 2.15, .73, .65, .65, .65, "#ff98b6");
      }
    } else if (item === "crystal") {
      for (const dir of [-1, 0, 1]) {
        put("gem", dir * .81, dir ? .68 : 1.31, dir ? .26 : -.22, .83, dir ? 1.24 : 2.12, .83,
          dir === 1 ? "#6e8efd" : dir ? "#b78afb" : "#68eeff", 0, -.32 * dir);
      }
    }
    if (item !== "none" && item !== "star") {
      put("pole", .06, .02, -.04, 2.35, .035, 1.87, surface === "grass" ? "#55b46e" : edge);
    }
    if (!start && !end && surface === "grass") {
      const dx = i % 2 === 0 ? 1.18 : -1.2;
      put("ball", dx, .13, .99, .35, .29, .35, "#35ac74");
      put("ball", dx + .29, .11, .67, .22, .24, .21, "#fff299");
      put("ball", dx - .28, .12, .63, .14, .2, .14, "#edffe6");
    } else if (!start && !end) {
      put("slab", -1.12, .015, -.88, .76, .03, .16, surface === "ice" ? "#d0faff" : "#ffe6ae", .36);
      put("slab", -.85, .015, -.58, .39, .03, .11, surface === "ice" ? "#d0faff" : "#ffe6ae", .36);
    }
  }
  return parts;
}

function Batch({ parts, children, translucent = false, unlit = false }: {
  parts: Part[]; children: ReactNode; translucent?: boolean; unlit?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  const capacity = Math.max(8, 2 ** Math.ceil(Math.log2(parts.length || 1)));
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const obj = new Object3D();
    const color = new Color();
    mesh.count = parts.length;
    parts.forEach(([x,y,z,w,h,d,tint,yaw,roll], i) => {
      obj.position.set(x,y,z);
      obj.rotation.set(0, yaw ?? 0, roll ?? 0);
      obj.scale.set(w,h,d);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, color.set(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts]);
  if (parts.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, capacity]}>
      {children}
      {unlit ? <meshBasicMaterial transparent={translucent} opacity={translucent ? .43 : 1}
        depthWrite={!translucent} toneMapped={false} /> :
        <meshStandardMaterial flatShading roughness={.78} toneMapped={false} />}
    </instancedMesh>
  );
}

const starShape = new Shape();
for (let i=0;i<10;i++) {
  const angle = i * Math.PI / 5, r = i % 2 ? .5 : 1.07;
  const x = Math.sin(angle)*r, y = Math.cos(angle)*r;
  if (i) starShape.lineTo(x, y); else starShape.moveTo(x, y);
}
starShape.closePath();
const starOptions = { depth: .24, bevelThickness: .105, bevelSize: .085, bevelSegments: 2 };

function Cap() {
  const geo = useMemo(() => new RoundedBoxGeometry(1,1,1,1,.088), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <primitive object={geo} attach="geometry" />;
}

function StarGeometry({ edit }: { edit: boolean }) {
  const geo = useMemo(() => new ExtrudeGeometry(starShape, starOptions).rotateX(edit ? -1.01 : -.21), [edit]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <primitive object={geo} attach="geometry" />;
}

const noStars: number[] = [];
export function Island({ board, edit = false, collected = noStars, ready = true }: {
  board: string; edit?: boolean; collected?: number[]; ready?: boolean;
}) {
  const parts = useMemo(() => partsFor(board, edit, collected), [board, edit, collected]);
  const stars = useRef<Group>(null);
  const gate = useRef<Group>(null);
  const hint = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (stars.current) stars.current.position.y = .16 * Math.sin(t * 2.3);
    if (gate.current) gate.current.rotation.z = t * .46;
    if (hint.current) hint.current.scale.setScalar(1 + .052 * Math.sin(t * 3.8));
  });
  return (
    <group>
      <Batch parts={parts.block}><Cap /></Batch>
      <Batch parts={parts.rock}><boxGeometry /></Batch>
      <Batch parts={parts.slab}><boxGeometry /></Batch>
      <Batch parts={parts.pole}><cylinderGeometry args={[.48,.53,1,9]} /></Batch>
      <Batch parts={parts.cone}><coneGeometry args={[.5,1,8]} /></Batch>
      <Batch parts={parts.ball}><icosahedronGeometry args={[1,1]} /></Batch>
      <Batch parts={parts.gem}><octahedronGeometry /></Batch>
      <Batch parts={parts.hole} translucent unlit><Cap /></Batch>
      <Batch parts={parts.mark} unlit><boxGeometry /></Batch>
      <group ref={stars}>
        <Batch parts={parts.star}>
          <StarGeometry edit={edit} />
        </Batch>
      </group>
      <group position={[0, 1.84, center(FINISH)[2]]} rotation={[edit ? -.62 : 0,0,0]}>
        <mesh>
          <torusGeometry args={[1.72, .23, 8, 40]} />
          <meshStandardMaterial color="#ffc149" emissive="#c6560c" emissiveIntensity={.5} toneMapped={false} />
        </mesh>
        <mesh>
          <torusGeometry args={[1.44, .071, 6, 40]} />
          <meshBasicMaterial color={ready ? "#fff9b5" : "#b46750"} toneMapped={false} />
        </mesh>
        <group ref={gate}>
          {[0,1,2,3].map(i => <mesh key={i} position={[2 * Math.cos(i*Math.PI/2), 2 * Math.sin(i*Math.PI/2), 0]}>
            <octahedronGeometry args={[.25]} /><meshBasicMaterial color="#fff6cc" toneMapped={false} />
          </mesh>)}
        </group>
      </group>
      {edit && board === STARTER && (
        <group ref={hint} position={center(GAP)}>
          {[0,1,2,3].map(i => (
            <group key={i} rotation-y={i * Math.PI/2}>
              <mesh position={[0,.09,1.72]}>
                <boxGeometry args={[3.54,.07,.12]} /><meshBasicMaterial color="#69ffdf" toneMapped={false} />
              </mesh>
            </group>
          ))}
          <RoundedBox args={[3.32,.075,3.32]} radius={.035} position={[0,.02,0]}>
            <meshBasicMaterial color="#65f8dd" toneMapped={false} transparent opacity={.29} />
          </RoundedBox>
        </group>
      )}
    </group>
  );
}
