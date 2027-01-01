import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import { ids, words, type Lang } from "./content";
import { SPAN } from "./Observatory";
import { spawnWalk, stepWalk, turnWalk } from "./walkMotion";
import { Icon } from "./Controls";
import "./walk.css";

export type WalkControl = {
  keys: Set<string>;
  forward: number;
  right: number;
  invalidate?: () => void;
  resetStick?: () => void;
  facePath?: () => void;
};

export function useWalkControl(): WalkControl {
  return useMemo(() => ({ keys: new Set<string>(), forward: 0, right: 0 }), []);
}

type CameraProps = {
  control: WalkControl;
  start: number;
  onReach: (index: number) => void;
  paused: boolean;
  reduced: boolean;
};

const movementKeys = new Set([
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
]);

export function WalkCamera({ control, start, onReach, paused, reduced }: CameraProps) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const { width, height } = useThree((s) => s.size);
  const keys = control.keys;
  // start is a spawn point only. Reporting a newly reached stop to React
  // must never teleport the camera to the middle of the pad.
  const current = useRef(start);
  const pose = useRef(spawnWalk(start, SPAN, width <= height)).current;
  useLayoutEffect(() => {
    const fov = camera.fov;
    const order = camera.rotation.order;
    camera.fov = Math.min(97, Math.max(62, 92 - 31 * (width / height - 0.6)));
    camera.updateProjectionMatrix();
    invalidate();
    return () => {
      camera.fov = fov;
      camera.rotation.order = order;
      camera.updateProjectionMatrix();
      invalidate();
    };
  }, [camera, invalidate, width, height]);

  useEffect(() => {
    if (paused) return;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    let drag: { id: number; x: number; y: number; travel: number } | undefined;
    let dragged = false;
    const release = () => {
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      drag = undefined;
      keys.clear();
      control.resetStick?.();
      control.forward = control.right = 0;
    };
    control.invalidate = invalidate;
    control.facePath = () => {
      pose.yaw = current.current === ids.length - 1 ? -Math.PI : 0;
      pose.glance = 0;
      pose.pitch = -0.14;
      invalidate();
    };
    window.addEventListener("blur", release, { signal });
    document.addEventListener("visibilitychange", release, { signal });
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button !== 0 || drag) return;
        dragged = false;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
        canvas.setPointerCapture(event.pointerId);
      },
      { signal }
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x,
          dy = event.clientY - drag.y;
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.travel += Math.hypot(dx, dy);
        if (drag.travel < 5) return;
        dragged = true;
        const gain = 2.8 / Math.max(350, Math.min(canvas.clientWidth, canvas.clientHeight));
        turnWalk(pose, -dx * gain, dy * gain);
        invalidate();
      },
      { signal }
    );
    const end = (event: PointerEvent) => {
      if (event.pointerId === drag?.id) drag = undefined;
    };
    canvas.addEventListener("pointerup", end, { signal });
    canvas.addEventListener("pointercancel", end, { signal });
    canvas.addEventListener("lostpointercapture", end, { signal });
    // A drag that ends back at its origin is still a look, not a portal click.
    canvas.addEventListener(
      "click",
      (event) => {
        if (dragged) event.stopImmediatePropagation();
      },
      { signal, capture: true }
    );
    return () => {
      lifetime.abort();
      control.invalidate = undefined;
      control.facePath = undefined;
      release();
    };
  }, [canvas, control, invalidate, keys, paused, pose]);

  useFrame((_, delta) => {
    if (!paused) {
      const dt = Math.min(0.07, delta);
      const down = (key: string) => Number(keys.has(key));
      const forward = control.forward + down("KeyW") - down("KeyS") + down("ArrowUp") - down("ArrowDown");
      const right = control.right + down("KeyD") - down("KeyA");
      const turn = down("ArrowRight") - down("ArrowLeft");
      if (turn) turnWalk(pose, turn * dt * 1.72, 0);
      if (forward || right) {
        const index = stepWalk(
          pose,
          forward,
          right,
          keys.has("ShiftLeft") || keys.has("ShiftRight"),
          dt,
          SPAN,
          ids.length
        );
        if (index !== current.current) {
          current.current = index;
          onReach(index);
        }
      }
      if (reduced && (turn || forward || right)) invalidate();
    }
    camera.position.set(pose.x, 1.53, pose.z);
    camera.rotation.set(pose.pitch, -Math.PI / 2 - pose.yaw - (pose.glance ?? 0), 0, "YXZ");
  }, -2);
  return null;
}

const labels = {
  en: {
    exit: "Guided tour",
    move: "Move",
    read: "Open chapter",
    align: "Face the path",
    hint: "Move with WASD · Drag to look",
  },
  ru: {
    exit: "К гиду",
    move: "Движение",
    read: "Открыть раздел",
    align: "Повернуться вдоль дорожки",
    hint: "WASD — идти · Потяни для обзора",
  },
  zh: {
    exit: "返回导览",
    move: "移动",
    read: "打开章节",
    align: "面向道路",
    hint: "WASD 移动 · 拖动环顾四周",
  },
};

type HudProps = {
  control: WalkControl;
  lang: Lang;
  index: number;
  onExit: () => void;
  onRead: () => void;
  paused: boolean;
};

export function WalkHud({ control, lang, index, onExit, onRead, paused }: HudProps) {
  const stick = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const copy = labels[lang];
  const title = words[lang].nav[index];
  // The DOM can take focus before the canvas has committed its first walk
  // frame. Capture that first W press as soon as the controls appear.
  useLayoutEffect(() => {
    if (paused) return;
    const keys = control.keys;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    window.addEventListener(
      "keydown",
      (event) => {
        if (
          !movementKeys.has(event.code) ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.defaultPrevented
        )
          return;
        if (
          event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches("input,textarea,select"))
        )
          return;
        if (event.code.startsWith("Arrow")) event.preventDefault();
        if (event.repeat) return;
        keys.add(event.code);
        control.invalidate?.();
      },
      { signal }
    );
    window.addEventListener("keyup", (event) => keys.delete(event.code), { signal });
    return () => {
      lifetime.abort();
      keys.clear();
    };
  }, [control, paused]);

  useEffect(() => {
    if (paused) return;
    const reset = () => {
      pointer.current = null;
      control.forward = control.right = 0;
      stick.current?.style.removeProperty("--knob");
    };
    control.resetStick = reset;
    return () => {
      control.resetStick = undefined;
      reset();
    };
  }, [control, paused]);

  useEffect(() => {
    if (paused) return;
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") onExit();
    }
    window.addEventListener("keydown", keyboard);
    return () => {
      window.removeEventListener("keydown", keyboard);
    };
  }, [paused, onExit]);
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.x - rect.width / 2,
      y = e.clientY - rect.y - rect.height / 2;
    const length = Math.hypot(x, y);
    const reach = rect.width * 0.31;
    const power = Math.min(1, Math.max(0, length / reach - 0.1) / 0.9);
    control.forward = (-y / Math.max(1, length)) * power;
    control.right = (x / Math.max(1, length)) * power;
    e.currentTarget.style.setProperty(
      "--knob",
      "translate(" + control.right * reach + "px," + -control.forward * reach + "px)"
    );
    control.invalidate?.();
  }
  function lift(e: ReactPointerEvent<HTMLDivElement>) {
    if (pointer.current === e.pointerId) control.resetStick?.();
  }
  if (paused) return null;
  return (
    <div className="walkHud">
      <div
        className="walkStick"
        role="group"
        aria-label={copy.move}
        ref={stick}
        onPointerDown={(e) => {
          if (pointer.current !== null || e.button !== 0) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
        onLostPointerCapture={lift}
      >
        <div />
      </div>
      <div className="walkActions">
        <button className="walkExit" onClick={onExit}>
          <Icon name="left" size={17} />
          {copy.exit}
        </button>
        <button className="walkRead" aria-label={copy.read + " · " + title} onClick={onRead}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <strong aria-live="polite">{title}</strong>
          <Icon name="right" size={17} />
        </button>
        <button
          className="walkAlign"
          aria-label={copy.align}
          title={copy.align}
          onClick={() => control.facePath?.()}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            width={21}
            height={21}
          >
            <path d="M12 2 21 21l-9-4-9 4z" />
          </svg>
        </button>
      </div>
      <span className="walkKeys">{copy.hint}</span>
    </div>
  );
}
