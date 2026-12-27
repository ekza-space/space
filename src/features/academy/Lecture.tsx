import { tr } from "../../i18n";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as T from "three";
import { canvasMap, dispose, seed } from "./kit";
import { lessons, fmt, reading, type Academy } from "./session";
import { professor } from "./professor";

const W = 1800,
  H = 780,
  scale = 5.74 / W,
  front = -1.884;
const chalk = "#fff4d8",
  mint = "#6cf6d2",
  amber = "#ffcc66";
function plot(index: number) {
  if (index >= 3) {
    // All examples share the same board bounds, including the zero axes.
    const { min, max, f, step } = lessons[index];
    const y =
      step === 1
        ? Array.from({ length: max - min + 1 }, (_, n) => f(min + n))
        : Array.from({ length: 101 }, (_, i) => f(min + ((max - min) * i) / 100));
    const x0 = Math.min(min, 0),
      y0 = Math.min(0, ...y),
      y1 = Math.max(0, ...y);
    const dx = 696 / (max - x0),
      dy = 470 / (y1 - y0 || 1);
    const ox = 925 - x0 * dx,
      oy = 610 + y0 * dy;
    return {
      ox,
      oy,
      dx,
      dy,
      left: 875,
      right: 1685,
      top: 69,
      bottom: 690,
      X: (x: number) => ox + x * dx,
      Y: (y: number) => oy - y * dy,
    };
  }
  const [ox, oy, dx, dy] = [
    [1280, 575, 147, 108],
    [1280, 390, 174, 116],
    [911, 673, 177, 70],
  ][index];
  return {
    ox,
    oy,
    dx,
    dy,
    left: 875,
    right: 1685,
    top: 69,
    bottom: 690,
    X: (x: number) => ox + x * dx,
    Y: (y: number) => oy - y * dy,
  };
}

function blackboard() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!,
    r = seed(8282);
  const grad = g.createRadialGradient(1030, 72, 35, 884, 408, 1060);
  grad.addColorStop(0, "#235153");
  grad.addColorStop(0.71, "#113a3d");
  grad.addColorStop(1, "#112f37");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4300; i++) {
    g.fillStyle = r() < 0.5 ? "#fff1c802" : "#071d2705";
    g.beginPath();
    g.ellipse(r() * W, r() * H, r() * 136, r() * 9, r() - 0.5, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 80000; i++) {
    g.fillStyle = r() < 0.5 ? "#faffd919" : "#132a3726";
    g.fillRect(r() * W, r() * H, r() * 2, 1.3);
  }
  return c;
}

function draw(map: T.CanvasTexture, base: HTMLCanvasElement, index: number, x: number, progress: number) {
  const g = map.image.getContext("2d") as CanvasRenderingContext2D;
  const lesson = lessons[index],
    p = plot(index);
  const { X, Y, ox, oy } = p;
  g.drawImage(base, 0, 0);
  function line(a: number, b: number, c: number, d: number, color: string, w = 3, dash: number[] = []) {
    g.beginPath();
    g.setLineDash(dash);
    g.moveTo(a, b);
    g.lineTo(c, d);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
    g.setLineDash([]);
  }
  function text(s: string, c: string, x: number, y: number, size: number, math = false) {
    g.font = math ? "italic " + size + "px Georgia, serif" : "600 " + size + "px Caveat, cursive";
    g.fillStyle = c;
    g.fillText(s, x, y, x < 790 ? (y === 635 ? 550 : 645) : 180);
  }
  g.lineJoin = g.lineCap = "round";
  text(lesson.title, chalk, 112, 157, 111);
  line(115, 188, 586, 180, mint, 4);
  line(191, 191, 565, 185, mint + "99", 2);
  text(lesson.formula, chalk, 119, 322, 78, true);
  if (index === 2) text("∫₁ᵇ 2x dx = b² − 1", mint, 119, 461, 62, true);
  else text(lesson.rule, mint, 119, 461, 74, true);
  const result = reading(index, x);
  const extra = index === 2 ? "b = " + fmt(x) + "     " + result : result;
  g.beginPath();
  g.roundRect(104, 535, 620, 148, 19);
  g.strokeStyle = amber + "bb";
  g.lineWidth = 3;
  g.stroke();
  text(extra, amber, 141, 635, index === 2 ? 54 : 64, true);
  line(799, 99, 799, 689, "#eaffdf33", 2, [8, 12]);
  g.save();
  g.beginPath();
  g.rect(p.left, p.top, p.right - p.left, p.bottom - p.top);
  g.clip();
  for (let j = -10; j <= 10; j++) {
    line(X(j), p.top, X(j), p.bottom, "#acfff521", 2);
    line(p.left, Y(j), p.right, Y(j), "#acfff521", 2);
  }
  if (index === 2) {
    g.beginPath();
    g.moveTo(X(1), oy);
    g.lineTo(X(1), Y(2));
    g.lineTo(X(x), Y(2 * x));
    g.lineTo(X(x), oy);
    g.closePath();
    g.fillStyle = amber + "59";
    g.fill();
    line(X(1), oy, X(1), Y(2), amber, 4);
  }
  line(p.left, oy, p.right, oy, chalk, 3);
  line(ox, p.top, ox, p.bottom, chalk, 3);
  for (const s of [-1, 1]) {
    line(ox, p.top, ox + 10 * s, p.top + 24, chalk, 3);
    line(p.right, oy, p.right - 21, oy + 9 * s, chalk, 3);
  }
  const example = index >= 3;
  const discrete = example && lesson.step === 1;
  const span = example ? lesson.max : index === 0 ? 2.16 : index === 1 ? 2.17 : 4.22;
  const begin = example ? lesson.min : index === 2 ? 0 : -span,
    end = begin + (span - begin) * progress;
  g.beginPath();
  g.strokeStyle = mint;
  g.lineWidth = 8;
  if (discrete) {
    for (let i = lesson.min; i <= end; i++) {
      g.beginPath();
      g.fillStyle = mint;
      g.arc(X(i), Y(lesson.f(i)), 11, 0, Math.PI * 2);
      g.fill();
    }
  } else
    for (let i = 0; i <= 150; i++) {
      const u = begin + ((end - begin) * i) / 150;
      g.lineTo(X(u), Y(lesson.f(u)));
    }
  if (!discrete) g.stroke();
  const px = X(x),
    py = Y(lesson.f(x));
  if (progress === 1) {
    line(px, oy, px, py, amber, 3, [10, 10]);
    if (example) {
      line(ox, py, px, py, amber, 3, [10, 10]);
    } else if (index !== 2) {
      const slope = lesson.slope(x);
      line(X(x - 6), Y(lesson.f(x) - 6 * slope), X(x + 6), Y(lesson.f(x) + 6 * slope), amber, 5);
    }
    g.beginPath();
    g.arc(px, py, 17, 0, Math.PI * 2);
    g.fillStyle = amber;
    g.strokeStyle = "#183335";
    g.lineWidth = 4;
    g.fill();
    g.stroke();
  }
  g.restore();
  text("y", chalk, ox + 22, p.top + 23, 48, true);
  text("x", chalk, p.right + 17, oy + 10, 48, true);
  if (Math.abs(x) > 0.31) text("0", chalk, ox - 40, oy + 48, 38, true);
  if (example) {
    const stride = Math.max(1, Math.ceil((lesson.max - lesson.min) / 7));
    for (let i = Math.ceil(lesson.min); i <= lesson.max; i += stride)
      if (i !== 0 && Math.abs(i - x) * p.dx > 42) text(fmt(i), chalk, X(i) - 10, oy + 43, 36, true);
    if (Math.abs(py - oy) > 48) text(fmt(lesson.f(x)), amber, ox - 48, py + 10, 33, true);
  } else {
    for (let i = index === 2 ? 1 : -2; i <= (index === 2 ? 4 : 2); i++)
      if (i && Math.abs(i - x) > 0.24) text(fmt(i), chalk + "c9", X(i) - 13, oy + 47, 36, true);
    for (let j = index === 1 ? -2 : 1; j <= (index === 2 ? 8 : index === 1 ? 2 : 4); j++) {
      if (!j || (index === 2 && j % 2 !== 0) || (Math.abs(x) < 0.31 && Math.abs(Y(j) - py) < 36)) continue;
      text(fmt(j), chalk + "bc", ox - (j < 0 ? 61 : 38), Y(j) + 11, 30, true);
    }
  }
  if (progress === 1) text(example ? fmt(x) : index === 2 ? "b" : "x₀", amber, px - 13, oy + 57, 49, true);
  map.needsUpdate = true;
  const target = progress < 1 ? end : x;
  return new T.Vector3((X(target) - 900) * scale, 2.05 + (390 - Y(lesson.f(target))) * scale, front + 0.016);
}

function Surface({ session }: { session: Academy }) {
  const state = useSyncExternalStore(session.subscribe, session.snapshot);
  const { x, lesson: i } = state;
  const mesh = useRef<T.Group>(null);
  const geo = useMemo(() => {
    const p = plot(i),
      f = lessons[i].f,
      origin = i >= 3 ? lessons[i].min : i === 2 ? 1 : i === 0 ? -2.1 : -2.13;
    const at = (u: number) => new T.Vector3((p.X(u) - 900) * scale, (390 - p.Y(f(u))) * scale, 0.63);
    const originPoint = at(x);
    if (lessons[i].step === 1) {
      const samples = Array.from({ length: lessons[i].max - origin + 1 }, (_, n) => at(origin + n));
      return { samples, originPoint };
    }
    const end = i >= 3 ? lessons[i].max : i === 2 ? x : -origin;
    const points = Array.from({ length: 85 }, (_, j) => {
      const u = origin + ((end - origin) * j) / 84;
      return new T.Vector3((p.X(u) - 900) * scale, (390 - p.Y(f(u))) * scale, 0);
    });
    const trace = new T.CatmullRomCurve3(points);
    const line = new T.TubeGeometry(trace, 90, 0.017, 7, false);
    const positions: number[] = [];
    for (const a of points) positions.push(a.x, a.y, 0, a.x, a.y, 0.63);
    const grid = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    if (i >= 3) return { grid, line, originPoint };
    const a = lessons[i].slope(x);
    const tangent = new T.Vector3(p.dx, p.dy * a, 0).normalize().multiplyScalar(0.64);
    const segment = new T.LineCurve3(originPoint.clone().sub(tangent), originPoint.clone().add(tangent));
    return { grid, line, tangent: new T.TubeGeometry(segment, 2, 0.014, 6), originPoint };
  }, [x, i]);
  useFrame(({ clock }) => {
    if (mesh.current) mesh.current.rotation.y = Math.sin(clock.elapsedTime * 0.7) * 0.21;
  });
  return (
    <group ref={mesh} position={[1.18, 2.05, front + 0.48]}>
      <group position={[-1.18, 0, 0]}>
        {geo.samples ? (
          geo.samples.map((point, n) => {
            return (
              <mesh key={n} position={point}>
                <sphereGeometry args={[0.035, 12, 8]} />
                <meshBasicMaterial color={mint} toneMapped={false} />
              </mesh>
            );
          })
        ) : (
          <>
            <mesh geometry={geo.line} position={[0, 0, 0.63]}>
              <meshBasicMaterial color={mint} toneMapped={false} />
            </mesh>
            <lineSegments geometry={geo.grid}>
              <lineBasicMaterial transparent opacity={0.35} color={mint} />
            </lineSegments>
          </>
        )}
        {geo.tangent && (
          <mesh geometry={geo.tangent}>
            <meshBasicMaterial color={amber} toneMapped={false} />
          </mesh>
        )}
        <mesh position={geo.originPoint}>
          <sphereGeometry args={[0.054, 14, 12]} />
          <meshBasicMaterial color={amber} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

export default function Lecture({ session }: { session: Academy }) {
  const { volume, focus } = useSyncExternalStore(session.subscribe, session.snapshot);
  const desk = useMemo(
    () => ({
      base: blackboard(),
      map: canvasMap(W, H),
      actor: professor(),
      start: -1,
      stamp: -1,
      last: "",
      point: new T.Vector3(),
    }),
    [],
  );
  useEffect(() => {
    document.fonts
      .load("600 64px Caveat", tr("Производная"))
      .then(() => {
        desk.last = "";
      })
      .catch(() => {});
    return () => {
      dispose(desk.actor.root);
      desk.map.dispose();
    };
  }, [desk]);
  useFrame(({ clock }) => {
    const { x, lesson, draw: stamp } = session.snapshot();
    const t = clock.elapsedTime;
    if (stamp !== desk.stamp) {
      desk.start = t;
      desk.stamp = stamp;
    }
    const progress = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 1
      : Math.min(1, Math.floor((t - desk.start) * 16) / 33);
    const id = [lesson, x, progress].join();
    if (desk.last !== id) {
      desk.point = draw(desk.map, desk.base, lesson, x, progress);
      desk.last = id;
    }
    desk.actor.update(t, desk.point, progress < 1, !!session.snapshot().caption);
  });
  const point = (e: ThreeEvent<PointerEvent>) => {
    const p = plot(session.snapshot().lesson),
      px = (e.uv?.x ?? 0) * W;
    if (px > p.left) session.move((px - p.ox) / p.dx);
  };
  return (
    <>
      <mesh
        position={[0, 2.05, front]}
        onPointerDown={point}
        onPointerMove={(e) => {
          if (e.buttons === 1) point(e);
        }}
      >
        <planeGeometry args={[W * scale, H * scale]} />
        <meshBasicMaterial map={desk.map} toneMapped={false} />
      </mesh>
      {volume && <Surface session={session} />}
      <primitive object={desk.actor.root} visible={!focus || session.snapshot().xr} />
    </>
  );
}
