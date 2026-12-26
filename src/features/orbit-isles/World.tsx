import { tr } from "../../i18n";
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useRapier } from "@react-three/rapier";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import type { PlayerPose } from "../../engine/types";
import { Player } from "../../components/player";
import { cell, center, materials, rectangles, SPAWN, trace, UNIT, type XYZ } from "./model";
import { Habitat } from "./Habitat";
import type { WorldSession } from "./session";

function Ground({ map }: { map: Uint8Array }) {
  const { rapier } = useRapier();
  const shapes = useMemo(() => rectangles(map), [map]);
  return (
    <RigidBody type="fixed" colliders={false}>
      {shapes.map((b) => (
        <CuboidCollider
          key={b.id + "-" + b.half.join(".")}
          args={b.half}
          position={b.pos}
          friction={0}
          frictionCombineRule={rapier.CoefficientCombineRule.Min}
        />
      ))}
    </RigidBody>
  );
}

type Props = {
  nickname: string;
  session: WorldSession;
  onMovement: (pose: PlayerPose) => void;
  avatar: string;
  avatarHeightScale?: number;
  strictAvatar: boolean;
  enabled: boolean;
};

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
// Fit two neighbours in portrait without changing the zoom when a visitor
// joins or overriding manual zoom when the screen rotates.
const initialRange = (aspect: number) => clamp(6 / aspect, 8.8, 14);
function Pilot({ session, onMovement, avatar, nickname, avatarHeightScale, strictAvatar, enabled }: Props) {
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const canvas = useThree((s) => s.gl.domElement);
  const set = useThree((s) => s.set),
    get = useThree((s) => s.get);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const camera = useMemo(() => new PerspectiveCamera(61, 1, 0.055, 220), []);
  const ray = useMemo(() => new Raycaster(), []);
  const cursor = useRef<Group>(null),
    drop = useRef<Mesh>(null);
  const tint = useRef<MeshBasicMaterial>(null);
  const guide = useRef<import("three").LineBasicMaterial>(null);
  const burst = useRef<Group>(null),
    burstAt = useRef(0);
  const hover = useRef<Vector2 | null>(null);
  const orbit = useRef({ yaw: 0, pitch: 0.335, range: initialRange(aspect) });
  const followTarget = useMemo(() => new Vector3(...SPAWN), []);
  const aim = useMemo(() => new Vector3(), []);
  const look = useMemo(() => new Vector3(), []);

  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [camera, get, set]);
  useLayoutEffect(() => {
    if (orbit.current.range === initialRange(camera.aspect)) orbit.current.range = initialRange(aspect);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
  useLayoutEffect(() => {
    orbit.current = { yaw: 0, pitch: 0.335, range: initialRange(camera.aspect) };
    session.player = [...session.spawnPosition];
  }, [view.spawn, session, camera]);

  const hit = (uv: Vector2, remove = false) => {
    ray.setFromCamera(uv, camera);
    const { board, selected } = session.snapshot();
    const picked = trace(board, ray.ray.origin.toArray(), ray.ray.direction.toArray(), 64);
    if (!picked) return;
    const value = remove ? 0 : selected;
    return { id: value ? picked.before : picked.id, value };
  };

  useLayoutEffect(() => {
    if (!enabled) return;
    const fingers = new Map<number, Vector2>();
    let tap: { point: Vector2; button: number } | undefined;
    const point = (e: PointerEvent) => new Vector2(e.clientX, e.clientY);
    const pointer = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return new Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, point(e));
      tap = fingers.size === 1 ? { point: point(e), button: e.button } : undefined;
      hover.current = null;
    };
    const move = (e: PointerEvent) => {
      const old = fingers.get(e.pointerId),
        next = point(e);
      if (!old) {
        hover.current = e.pointerType === "mouse" ? pointer(e) : null;
        return;
      }
      if (tap && tap.point.distanceTo(next) < (e.pointerType === "touch" ? 10 : 5)) return;
      tap = undefined;
      const angles = orbit.current;
      if (fingers.size === 1) {
        angles.yaw -= (next.x - old.x) * 0.006;
        angles.pitch = clamp(angles.pitch + (next.y - old.y) * 0.005, -0.26, 1.37);
      } else if (fingers.size === 2) {
        const other = [...fingers.values()].find((v) => v !== old)!;
        angles.range = clamp(
          (angles.range * old.distanceTo(other)) / Math.max(1, next.distanceTo(other)),
          3.6,
          19,
        );
      }
      fingers.set(e.pointerId, next);
    };
    const cancel = (e: PointerEvent) => {
      if (fingers.delete(e.pointerId)) tap = undefined;
    };
    const up = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      const click = tap;
      cancel(e);
      if (!click || click.point.distanceTo(point(e)) > 10 || session.snapshot().shared) return;
      const target = hit(pointer(e), click.button === 2);
      if (!target) {
        session.message(tr("Tap a block to build on it"));
        return;
      }
      if (session.edit(target.id, target.value) && burst.current) {
        burst.current.position.fromArray(center(...cell(target.id)));
        burstAt.current = performance.now();
      }
      hover.current = e.pointerType === "mouse" ? pointer(e) : null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const o = orbit.current;
      o.range = clamp(o.range * Math.exp(clamp(e.deltaY * 0.0015, -0.45, 0.45)), 3.6, 19);
    };
    const leave = () => {
      hover.current = null;
    };
    const reset = () => {
      fingers.clear();
      tap = undefined;
      leave();
    };
    const prevent = (e: Event) => e.preventDefault();
    const prior = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("pointercancel", cancel);
    canvas.addEventListener("lostpointercapture", cancel);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("contextmenu", prevent);
    window.addEventListener("blur", reset);
    return () => {
      reset();
      canvas.style.touchAction = prior;
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("lostpointercapture", cancel);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("contextmenu", prevent);
      window.removeEventListener("blur", reset);
    };
  }, [session, canvas, enabled, camera, ray]);

  useFrame(() => {
    const { yaw, pitch, range } = orbit.current;
    const { x, y, z } = followTarget;
    aim.set(x, y + 0.6, z);
    look.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const wall = trace(view.board, aim.toArray(), look.toArray(), range + 0.18);
    const zoom = wall ? Math.max(0.18, wall.distance - 0.19) : range;
    camera.position.copy(aim).addScaledVector(look, zoom);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    if (drop.current) {
      const below = trace(view.board, [x, y, z], [0, -1, 0], 6);
      drop.current.visible = !!below;
      if (below) drop.current.position.set(x, y - below.distance + 0.025, z);
    }
    if (cursor.current && tint.current && guide.current) {
      const target = enabled && !view.shared && hover.current ? hit(hover.current) : undefined;
      cursor.current.visible = !!target && target.id >= 0;
      if (target && target.id >= 0) {
        const { id, value } = target;
        const invalid = session.reason(id, value);
        cursor.current.position.fromArray(center(...cell(id)));
        tint.current.color.set(!value || invalid ? "#ff7160" : materials[value].cap);
        guide.current.color.set(!value || invalid ? "#ff715d" : "#ffffff");
      }
    }
    if (burst.current) {
      const t = (performance.now() - burstAt.current) / 420;
      burst.current.visible = t < 1;
      if (t < 1)
        burst.current.children.forEach((piece, i) => {
          piece.position.set(
            Math.cos(i * 2.4) * (0.35 + t),
            t * (2 + (i % 3) * 0.5) - 2.8 * t * t,
            Math.sin(i * 2.4) * (0.35 + t),
          );
          piece.rotation.x = t * 4 + i;
          piece.scale.setScalar(0.16 * (1 - t));
        });
    }
  }, -1);

  return (
    <>
      <Player
        charName={nickname}
        nameScale={0.26}
        charPath={avatar}
        avatarHeightScale={avatarHeightScale}
        strictAvatar={strictAvatar}
        controlsEnabled={enabled}
        followTarget={followTarget}
        onMovement={onMovement}
        spawnPosition={session.spawnPosition}
        fallResetY={-10}
        respawnRequest={view.spawn}
        onPosition={(p: XYZ) => {
          session.player = p;
        }}
      />
      <mesh ref={drop} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.58, 24]} />
        <meshBasicMaterial transparent opacity={0.24} color="#291955" depthWrite={false} />
      </mesh>
      <group ref={cursor} visible={false}>
        <mesh>
          <boxGeometry args={[UNIT + 0.02, UNIT + 0.02, UNIT + 0.02]} />
          <meshBasicMaterial ref={tint} transparent opacity={0.36} depthWrite={false} />
        </mesh>
        <lineSegments>
          <edgesGeometry args={[outline]} />
          <lineBasicMaterial ref={guide} toneMapped={false} />
        </lineSegments>
      </group>
      <group ref={burst} visible={false}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i}>
            <octahedronGeometry />
            <meshBasicMaterial toneMapped={false} color={i % 2 ? "#ffda82" : "#eaffff"} />
          </mesh>
        ))}
      </group>
    </>
  );
}

const outline = new BoxGeometry(UNIT + 0.032, UNIT + 0.032, UNIT + 0.032);
export default function World(props: Props) {
  const session = props.session;
  const { board, paused } = useSyncExternalStore(session.subscribe, session.snapshot);
  return (
    <>
      <Habitat map={board} slot={session.slot} />
      <Ground map={board} />
      <Pilot {...props} enabled={props.enabled && !paused} />
    </>
  );
}
