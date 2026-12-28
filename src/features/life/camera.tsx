import { useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { width, depth, type Point } from "./model";
import type { Life } from "./session";

const { clamp } = MathUtils;
export function Lens({ life, enabled }: { life: Life; enabled: boolean }) {
  const { get, set, gl } = useThree();
  const camera = useMemo(() => new PerspectiveCamera(35, 1, 0.1, 1200), []);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [get, set, camera]);

  useFrame(({ size }) => {
    const { x, z, zoom } = life.view;
    const portrait = life.view.auto && size.width < size.height * 0.75;
    const angle = portrait ? 1.4 : life.view.angle;
    const pitch = portrait ? 1.08 : life.view.pitch;
    const rect = life.viewport;
    const w = size.width,
      h = size.height;
    const availX = Math.max(100, (rect?.width ?? w) * 0.965);
    const availY = Math.max(80, (rect?.height ?? h) * 0.96);
    const f = (0.5 * h) / Math.tan((camera.fov * Math.PI) / 360);
    const sn = Math.sin(angle),
      cs = Math.cos(angle),
      sp = Math.sin(pitch),
      cp = Math.cos(pitch);
    // Fit all four corners, compensating for the foreground edge being closer.
    let d = 0;
    for (const a of [-width / 2 - 1, width / 2 + 1])
      for (const b of [-depth / 2 - 1, depth / 2 + 1]) {
        const along = a * sn + b * cs;
        d = Math.max(
          d,
          along * cp + 2 * f * Math.max(Math.abs(a * cs - b * sn) / availX, Math.abs(along * sp) / availY),
        );
      }
    const distance = d / zoom;
    camera.position.set(x + sn * cp * distance, sp * distance, z + cs * cp * distance);
    camera.up.set(-sn * sp, cp, -cs * sp);
    camera.lookAt(x, 0, z);
    const offset = rect ? (rect.top + rect.bottom) / 2 - size.top - h / 2 : 0;
    camera.setViewOffset(w, h, 0, -offset + availY * 0.054 * cp, w, h);
    camera.updateMatrixWorld();
  }, -1);

  useLayoutEffect(() => {
    if (!enabled) return;
    const el = gl.domElement;
    const view = life.view;
    const ray = new Raycaster(),
      plane = new Plane(new Vector3(0, 1, 0), 0);
    const pointers = new Map<number, Vector2>();
    const pos = (e: PointerEvent) => new Vector2(e.clientX, e.clientY);
    const hit = (p: Vector2) => {
      const b = el.getBoundingClientRect();
      ray.setFromCamera(
        new Vector2((2 * (p.x - b.left)) / b.width - 1, 1 - (2 * (p.y - b.top)) / b.height),
        camera,
      );
      return ray.ray.intersectPlane(plane, new Vector3());
    };
    const cell = (p: Vector2): Point | null => {
      const point = hit(p);
      if (!point) return null;
      const x = Math.floor(point.x + width / 2),
        z = Math.floor(point.z + depth / 2);
      return x < 0 || z < 0 || x >= width || z >= depth ? null : [x, z];
    };
    const pan = (from: Vector2, to: Vector2) => {
      const before = hit(from),
        after = hit(to);
      if (!before || !after) return;
      view.x = clamp(view.x + before.x - after.x, -width / 2, width / 2);
      view.z = clamp(view.z + before.z - after.z, -depth / 2, depth / 2);
    };
    const zoom = (factor: number, anchor: Vector2) => {
      const old = view.zoom;
      view.zoom = clamp(old * factor, 1, 5);
      const at = hit(anchor);
      if (at) {
        view.x = clamp(at.x + ((view.x - at.x) * old) / view.zoom, -width / 2, width / 2);
        view.z = clamp(at.z + ((view.z - at.z) * old) / view.zoom, -depth / 2, depth / 2);
      }
      if (view.zoom === 1) view.x = view.z = 0;
    };
    let start = new Vector2(),
      moved = false,
      secondary = false,
      last: Point | null = null;
    const down = (e: PointerEvent) => {
      if (life.help) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, pos(e));
      if (pointers.size > 1) {
        moved = true;
        life.drawing = false;
        last = null;
        life.cursor = null;
        return;
      }
      start = pos(e);
      moved = false;
      secondary = e.button !== 0 || e.shiftKey;
      last = null;
      life.cursor = cell(start);
      life.drawing = !secondary && life.brush && !!life.cursor;
    };
    const move = (e: PointerEvent) => {
      if (life.help) return;
      const now = pos(e),
        previous = pointers.get(e.pointerId);
      if (!previous) {
        life.cursor = cell(now);
        return;
      }
      pointers.set(e.pointerId, now);
      if (pointers.size > 1) {
        const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
        const from = other.clone().lerp(previous, 0.5),
          to = other.clone().lerp(now, 0.5);
        zoom(Math.max(8, other.distanceTo(now)) / Math.max(8, other.distanceTo(previous)), from);
        pan(from, to);
        return;
      }
      if (!moved && start.distanceTo(now) < 5) return;
      moved = true;
      life.cursor = null;
      if (life.drawing) {
        const point = cell(now);
        if (!point) return;
        const [ax, az] = last || cell(start) || point;
        const dx = point[0] - ax,
          dz = point[1] - az;
        const length = Math.max(Math.abs(dx), Math.abs(dz), 1);
        for (let k = last ? 1 : 0; k <= length; k++)
          life.put([Math.round(ax + (dx * k) / length), Math.round(az + (dz * k) / length)], k === 0);
        last = point;
      } else if (secondary) pan(previous, now);
      else {
        if (view.auto && el.clientWidth < el.clientHeight * 0.75) {
          view.angle = 1.4;
          view.pitch = 1.08;
        }
        view.auto = false;
        view.angle -= (now.x - previous.x) * 0.008;
        view.pitch = clamp(view.pitch + (now.y - previous.y) * 0.006, 0.26, Math.PI / 2);
      }
    };
    const end = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      const point = cell(pos(e));
      if (e.type === "pointerup" && !moved && !secondary && !life.help && point) life.put(point);
      life.cursor = null;
      life.drawing = false;
      moved = true;
    };
    const leave = () => {
      life.cursor = null;
    };
    const menu = (e: Event) => e.preventDefault();
    const wheel = (e: WheelEvent) => {
      if (life.help) return;
      e.preventDefault();
      zoom(
        Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -180, 180) * 0.002),
        new Vector2(e.clientX, e.clientY),
      );
      life.cursor = null;
    };
    const old = el.style.touchAction;
    el.style.touchAction = "none";
    const controller = new AbortController();
    const opts = { signal: controller.signal };
    el.addEventListener("pointerdown", down, opts);
    el.addEventListener("pointermove", move, opts);
    el.addEventListener("pointerup", end, opts);
    el.addEventListener("pointercancel", end, opts);
    el.addEventListener("lostpointercapture", end, opts);
    el.addEventListener("pointerleave", leave, opts);
    el.addEventListener("contextmenu", menu, opts);
    el.addEventListener("wheel", wheel, { ...opts, passive: false });
    return () => {
      controller.abort();
      el.style.touchAction = old;
      life.cursor = null;
      life.drawing = false;
    };
  }, [gl, camera, life, enabled]);
  return null;
}
