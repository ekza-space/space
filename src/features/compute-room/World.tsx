import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, PerspectiveCamera } from "three";
import type { PlayerPoseCallback } from "../realtime/useRealtimeMovementPublisher";
import type { Facility } from "./session";
import { hall } from "./hall";
import { Floor } from "./Floor";

type Props = { facility: Facility; enabled: boolean; onMovement: PlayerPoseCallback; leave: () => void };
export default function World({ facility, enabled, onMovement, leave }: Props) {
  const room = useMemo(hall, []);
  const { camera, gl } = useThree();
  const pose = useRef({ x: 0, z: 3.05, yaw: 0, pitch: 0.014, reset: 0 });
  const keys = useMemo(() => new Set<string>(), []);
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const fov = camera.fov,
      near = camera.near,
      rotation = camera.quaternion.clone(),
      position = camera.position.clone();
    camera.near = 0.04;
    camera.updateProjectionMatrix();
    return () => {
      camera.fov = fov;
      camera.near = near;
      camera.quaternion.copy(rotation);
      camera.position.copy(position);
      camera.updateProjectionMatrix();
    };
  }, [camera]);
  useEffect(() => {
    const update = () => room.update(facility.snapshot().current);
    update();
    const stop = facility.subscribe(update);
    return () => {
      stop();
      room.dispose();
    };
  }, [facility, room]);
  useEffect(() => {
    if (!enabled) return;
    const canvas = gl.domElement;
    let drag: number | undefined,
      x = 0,
      y = 0;
    const down = (e: PointerEvent) => {
      if (drag !== undefined || e.button !== 0 || facility.snapshot().panel) return;
      drag = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      canvas.setPointerCapture(drag);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== drag) return;
      const p = pose.current;
      p.yaw -= (e.clientX - x) * 0.004;
      p.pitch = MathUtils.clamp(p.pitch - (e.clientY - y) * 0.003, -1.06, 1.06);
      x = e.clientX;
      y = e.clientY;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === drag) drag = undefined;
    };
    const key = (e: KeyboardEvent) => {
      if (e.type === "keyup") {
        keys.delete(e.code);
        return;
      }
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        facility.snapshot().panel ||
        (e.target as HTMLElement)?.closest?.("textarea,input,[contenteditable=true]")
      )
        return;
      if (/^(Key[WASD]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code)) {
        keys.add(e.code);
        e.preventDefault();
      }
    };
    const clear = () => {
      keys.clear();
      drag = undefined;
    };
    const last = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("lostpointercapture", end);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", clear);
    return () => {
      clear();
      canvas.style.touchAction = last;
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("lostpointercapture", end);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", clear);
    };
  }, [enabled, gl, keys, facility]);
  useFrame(({ size }, delta) => {
    const p = pose.current;
    if (p.reset !== facility.reset)
      Object.assign(p, { x: 0, z: 3.05, pitch: 0.014, yaw: 0, reset: facility.reset });
    const dt = Math.min(0.06, delta);
    const moving = enabled && !facility.snapshot().panel;
    const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
    if (moving) {
      const x = +keys.has("KeyD") - +keys.has("KeyA") + facility.touch.x;
      const z =
        +(keys.has("KeyS") || keys.has("ArrowDown")) -
        +(keys.has("KeyW") || keys.has("ArrowUp")) +
        facility.touch.z;
      p.yaw += (+keys.has("ArrowLeft") - +keys.has("ArrowRight")) * dt * 1.8;
      const speed = ((sprint ? 4.7 : 2.55) * dt) / Math.max(1, Math.hypot(x, z));
      const a = Math.cos(p.yaw),
        b = Math.sin(p.yaw);
      p.x = MathUtils.clamp(p.x + speed * (x * a + z * b), -1.91, 1.91);
      p.z = MathUtils.clamp(p.z + speed * (z * a - x * b), -3.1, 6.15);
    } else keys.clear();
    const fov = MathUtils.clamp(60 / Math.min(1, size.width / size.height), 60, 85);
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(p.x, 1.62, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0, "YXZ");
    onMovement({
      position: [p.x, 1, p.z],
      rotationY: MathUtils.euclideanModulo(p.yaw + Math.PI, 2 * Math.PI),
      sprint,
    });
  });
  return (
    <>
      <color attach="background" args={["#090d10"]} />
      <ambientLight intensity={1.6} />
      <directionalLight position={[3, 6, 2]} intensity={1.8} />
      <Floor />
      <primitive
        object={room.root}
        dispose={null}
        onClick={(e: { object: unknown; delta: number }) => {
          if (!enabled || e.delta > 5) return;
          if (e.object === room.screen || room.racks.has(e.object)) facility.show(true);
          if (e.object === room.exit) leave();
        }}
      />
    </>
  );
}
