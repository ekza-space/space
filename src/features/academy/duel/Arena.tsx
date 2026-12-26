import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { Kit, canvasMap, dispose, halo, up } from "../kit";
import type { Academy } from "../session";
import { useSeats } from "../Seats";
import { courier, planet, sparks } from "../radar/models";
import { citadel, heavens, horizon, shard, teams } from "./scenery";
import { duel, views, type Duel } from "./session";
import { puzzle, catcher, incoming, height, type Vec } from "./rules";

function label(text: string, color: string) {
  const map = canvasMap(128, 70),
    c = map.image.getContext("2d")!;
  c.fillStyle = "#091531ed";
  c.beginPath();
  c.roundRect(2, 2, 124, 66, 21);
  c.fill();
  c.strokeStyle = color;
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = "#fff";
  c.font = "bold 40px sans-serif";
  c.textAlign = "center";
  c.fillText(text, 64, 49);
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
  );
  sprite.userData.tag = text;
  sprite.renderOrder = 10;
  return sprite;
}
function trail(k: Kit, fn: (t: number) => Vec, a: number, b: number, color: string, size: number) {
  const steps = 80;
  for (let j = 0; j < steps; j++) {
    const t = a + ((b - a) * j) / steps,
      t2 = a + ((b - a) * (j + 0.65)) / steps;
    k.bar(fn(t), fn(t2), size, color, size, 6, 2);
  }
}
function guides(state: ReturnType<Duel["snapshot"]>) {
  const { game: g, page, phase, t, z, route, b } = state;
  const home = page !== "battle";
  const q = puzzle(g, route),
    side = g.turn % 2,
    attacker = teams[side].light,
    defender = teams[1 - side].light;
  const aim = home ? { t: 4, z: q.z(4) } : { t, z };
  const attack = phase === "attack" && !home;
  const dial = home ? q.b : b;
  const k = new Kit();
  const grid = "#3b6390";
  for (let j = -5; j <= 5; j++) {
    k.bar([-7, -1, j], [7, -1, j], j === 0 ? 0.025 : 0.014, j === 0 ? "#98bbeb" : grid, 0.013, 4, 2);
  }
  for (let x = -7; x <= 7; x++) k.bar([x, -1, -5], [x, -1, 5], 0.014, grid, 0.014, 4, 2);
  const path = (v: number) => incoming(q, side, v, dial);
  trail(k, path, 0, q.duration, attacker, 0.052);
  const goal = incoming(q, side, q.duration);
  k.ring(goal, 0.81, 0.065, defender, [0, 0, 0], 2);
  k.ring(goal, 0.78, 0.035, defender, [0, Math.PI / 2, 0], 2);
  const response = (v: number) => catcher(q, side, aim, v);
  const counter = !!g.block || phase === "defense" || home;
  if (counter) {
    trail(k, response, 1, aim.t, defender, 0.054);
    const p = response(aim.t);
    k.ring(p, 0.67, 0.06, defender, [0, 0, 0], 2);
    k.ring(p, 0.71, 0.043, defender, [Math.PI / 2, 0, 0], 2);
    k.bar([p[0], -1, p[2]], p, 0.021, defender, 0.021, 4, 2);
    if (q.curve) k.bar([p[0], p[1], -5], [p[0], p[1], 5], 0.023, "#ffeab0", 0.023, 4, 2);
  }
  const labels = [];
  for (let i = 1; i < q.duration; i++) {
    const pos = path(i);
    k.ball(pos, [0.129, 0.129, 0.129], attacker, 1, 2);
    if (q.curve) k.bar([pos[0], -1, pos[2]], pos, 0.013, "#6597ba", 0.013, 4, 2);
    if (!home && !attack && i > 1) {
      const dot = label("t" + i, attacker);
      dot.position.set(pos[0], pos[1] + 1.11, pos[2]);
      dot.userData.z = pos[2];
      labels.push(dot);
    }
  }
  if (attack) {
    const teamTag = label("h" + q.end, defender);
    teamTag.position.set(goal[0], goal[1] + 1.2, 0);
    labels.push(teamTag);
  }
  if (attack) {
    const landing = path(q.duration);
    k.ball(landing, [0.22, 0.22, 0.22], attacker, 1, 2);
    k.bar(landing, goal, 0.02, "#ffe39e", 0.02, 5, 2);
  }
  const group = k.finish();
  if (labels.length) group.add(...labels);
  halo(group, goal, 2.1, 2.1, defender, 0.9);
  if (counter) halo(group, response(aim.t), 2.2, 2.2, defender, 0.55);
  return group;
}
function Towers({ session, game }: { session: Academy; game: Duel }) {
  const Seat = useSeats();
  const { roster } = useSyncExternalStore(session.subscribe, session.snapshot);
  const { game: g, mode, me, page } = useSyncExternalStore(game.subscribe, game.snapshot);
  const buildings = useMemo(() => [citadel(0), citadel(1)], []);
  useLayoutEffect(() => () => buildings.forEach(dispose), [buildings]);
  return (
    <>
      {buildings.map((item, i) => {
        const id = mode === "online" && i !== me ? g.pilots[i]?.id : undefined;
        const player =
          mode === "online" && page === "battle" ? i === me || (!!id && !!roster?.peers[id]) : i === me;
        return (
          <group key={i} position={[i ? 9 : -9, 0, 0]}>
            <primitive object={item} dispose={null} />
            {Seat && player && (
              <Seat id={id} at={[i ? -0.36 : 0.36, 0.39, 2.27]} standing size={1.26} yaw={i ? -1.26 : 1.26} />
            )}
          </group>
        );
      })}
    </>
  );
}
const dir = new T.Vector3(),
  temp = new T.Vector3();
function place(ship: T.Group, fn: (t: number) => Vec, t: number, color: string) {
  const p = fn(t);
  ship.position.fromArray(p);
  // One path for the position, the facing direction and the contact test.
  dir
    .fromArray(fn(t + 0.002))
    .sub(temp.fromArray(fn(t - 0.002)))
    .normalize();
  if (dir.lengthSq()) ship.quaternion.setFromUnitVectors(up, dir);
  ship.scale.setScalar(0.71);
  (ship.children[ship.children.length - 1] as T.Sprite).material.color.set(color);
}
export default function Arena({ session }: { session: Academy }) {
  const game = duel(session),
    s = useSyncExternalStore(game.subscribe, game.snapshot);
  const lens = useMemo(() => new T.PerspectiveCamera(42, 1, 0.08, 380), []);
  const plan = useMemo(
    () => Object.assign(new T.OrthographicCamera(-1, 1, 1, -1, 0.08, 380), { manual: true }),
    [],
  );
  const get = useThree((r) => r.get),
    set = useThree((r) => r.set);
  const time = useRef(0);
  const fog = useMemo(() => new T.Fog("#6467ab", 44, 108), []);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const pathGroup = useMemo(() => guides(s), [s.game, s.page, s.phase, s.route, s.t, s.z, s.b]);
  const objects = useMemo(() => {
    const moon = planet();
    moon.position.set(-7, 2, -30);
    moon.scale.setScalar(4.2);
    return {
      moon,
      sky: heavens(),
      horizon: horizon(),
      shot: courier(),
      counter: courier(),
      fireworks: sparks(),
      blue: shard(teams[0].light),
      red: shard(teams[1].light),
    };
  }, []);
  useLayoutEffect(() => {
    const { camera, gl } = get(),
      tone = gl.toneMapping;
    set({ camera: lens });
    gl.toneMapping = T.NoToneMapping;
    return () => {
      set({ camera });
      gl.toneMapping = tone;
    };
  }, [get, set, lens]);
  useLayoutEffect(() => () => Object.values(objects).forEach(dispose), [objects]);
  useLayoutEffect(() => () => dispose(pathGroup), [pathGroup]);
  useFrame(({ size }, delta) => {
    const el = views.get(game);
    if (!el) return;
    const view = el.getBoundingClientRect();
    if (view.width < 1 || view.height < 1) return;
    if (!reduced) time.current += Math.min(0.1, delta);
    const now = time.current;
    game.advance(delta);
    const { page, phase, game: g, route, t, z, b } = game.snapshot();
    const q = puzzle(g, route),
      side = g.turn % 2;
    const home = page !== "battle";
    const aim = home ? { t: 4, z: q.z(4) } : { t, z };
    const dial = home ? q.b : b;
    const { shot, counter, fireworks, blue, red, moon, sky } = objects;
    const { az, tilt, zoom, flat } = game.camera;
    const camera = flat && !home ? plan : lens;
    if (get().camera !== camera) set({ camera });
    const yaw = home ? -0.44 + 0.2 * Math.sin(now * 0.23) : az;
    const elevation = home ? 0.37 : tilt;
    // At a shallow viewing angle the distant terrain must stay below the islands.
    objects.horizon.position.y = -13 + 12 * Math.min(1, elevation / 0.35);
    moon.position.set(camera === plan ? 0 : -7, camera === plan ? -1.9 : 2, -30);
    const portrait = view.height > view.width;
    const width = portrait ? 27.8 : home ? 31.5 : 30.3;
    const scale = Math.max(width / view.width, 16.2 / view.height) / (home ? 1 : zoom);
    const distance =
      camera === plan ? 36 : (size.height * scale * 0.5) / Math.tan((lens.fov * Math.PI) / 360);
    // Fog follows the camera when it pulls back on narrow screens.
    fog.near = distance + 12;
    fog.far = distance + 66;
    for (const child of pathGroup.children) {
      if (child instanceof T.Sprite && child.userData.tag) {
        const factor = Math.max(0.85, scale * 21);
        child.visible =
          view.width >= 690 || flat || child.userData.tag === "t" + aim.t || child.userData.tag[0] === "h";
        if (child.userData.z !== undefined) {
          const z = child.userData.z;
          child.position.z = z + (elevation > 1.3 ? (z < 0 ? 1 : -1) * factor : 0);
        }
        child.scale.set(1.34 * factor, 0.73 * factor, 1);
      }
    }
    camera.position.set(
      distance * Math.sin(yaw) * Math.cos(elevation),
      3.05 + distance * Math.sin(elevation),
      distance * Math.cos(yaw) * Math.cos(elevation),
    );
    camera.lookAt(0, 3.05, 0);
    if (camera === plan) {
      // No perspective shift between a point on the grid and a point off it.
      // Each view projects exactly onto either XY or XZ.
      plan.left = -(view.left + view.width * 0.5) * scale;
      plan.top = (view.top + view.height * 0.5) * scale;
      plan.right = plan.left + size.width * scale;
      plan.bottom = plan.top - size.height * scale;
      plan.updateProjectionMatrix();
    } else
      lens.setViewOffset(
        size.width,
        size.height,
        size.width * 0.5 - view.left - view.width * 0.5,
        size.height * 0.5 - view.top - view.height * 0.5,
        size.width,
        size.height,
      );
    sky.position.copy(camera.position);
    moon.children[0].rotation.y = now * 0.055;
    [blue, red].forEach((crystal, i) => {
      crystal.position.set((i ? 1 : -1) * 10.05, 6.96 + 0.16 * Math.sin(now * 1.35 + i), -0.65);
      crystal.rotation.y = now * 0.66 + i;
      crystal.scale.setScalar(phase === "result" && g.winner !== i ? 0.72 : 1);
    });
    const captured = !!g.block && q.valid(g.block);
    const arrived = phase === "result";
    const flight = phase === "flight";
    const path = (time: number) => incoming(q, side, time, dial);
    const reply = (time: number) => catcher(q, side, aim, time);
    const demo = 1.44 + 1.06 * Math.sin(now * 0.8);
    const at = home ? demo : game.time;
    place(shot, path, at, teams[side].light);
    place(
      counter,
      reply,
      home ? 2.36 + 1.03 * Math.sin(now * 0.81) : Math.min(aim.t, Math.max(1, at)),
      teams[1 - side].light,
    );
    shot.visible = !arrived || game.age < 0.22;
    counter.visible = home || phase === "defense" || (flight && !!g.block && at >= 1 && at <= aim.t + 0.18);
    fireworks.visible = arrived && game.age < 1.6 && !reduced;
    if (fireworks.visible) {
      fireworks.position.fromArray(path(captured ? t : q.duration));
      fireworks.scale.setScalar(0.27 + game.age * 1.32);
      fireworks.position.y -= game.age * game.age;
      fireworks.rotation.z = game.age * 0.68;
      const mesh = fireworks.children[0] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
      mesh.material.transparent = true;
      mesh.material.opacity = Math.min(1, 1.6 - game.age);
    }
  });
  return (
    <>
      <color attach="background" args={["#172657"]} />
      <primitive object={fog} attach="fog" />
      <hemisphereLight args={["#ffeefe", "#a0b8ff", 1.56]} />
      <directionalLight position={[6, 12, 8]} intensity={1.99} color="#ffecd7" />
      <directionalLight position={[-9, 6, -6]} intensity={1.52} color="#83bbff" />
      <Towers session={session} game={game} />
      {Object.values(objects).map((obj) => (
        <primitive key={obj.uuid} object={obj} dispose={null} />
      ))}
      <primitive object={pathGroup} dispose={null} />
    </>
  );
}
