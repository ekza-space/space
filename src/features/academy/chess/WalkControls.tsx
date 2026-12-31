import { useLayoutEffect, useRef, type PointerEvent } from "react";
import { useIsMobileUi } from "../../../utils/useIsMobileUi";
import { tr } from "../../../i18n";
import type { Match } from "./match";

const keys = new Set([
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowRight",
  "ArrowLeft",
  "ShiftLeft",
  "ShiftRight",
]);

export function WalkControls({ match, enabled }: { match: Match; enabled: boolean }) {
  const mobile = useIsMobileUi();
  const floor = match.floor;
  const pointer = useRef(-1);
  const knob = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!enabled) return;
    const reset = () => {
      floor.reset();
      pointer.current = -1;
      if (knob.current) knob.current.style.transform = "";
    };
    const down = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        e.defaultPrevented ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (!match.walking || match.snapshot().login) return;
      if (keys.has(e.code)) {
        e.preventDefault();
        floor.keys.add(e.code);
      }
      if (e.code === "KeyE" && !e.repeat) {
        const slot = floor.nearest();
        const desk = floor.plan.desks.find((d) => d.slot === slot);
        if (desk) match.open(desk.table?.id ?? 0, desk.slot);
      }
    };
    const up = (e: KeyboardEvent) => floor.keys.delete(e.code);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      reset();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [match, floor, enabled, mobile]);
  if (!enabled || !mobile) return null;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.x - box.width / 2,
      z = e.clientY - box.y - box.height / 2;
    const d = Math.hypot(x, z);
    const scale = d < 6 ? 0 : 1 / Math.max(d, box.width * 0.34);
    floor.stick.x = x * scale;
    floor.stick.z = z * scale;
    knob.current!.style.transform =
      "translate(" + x * scale * box.width * 0.3 + "px," + z * scale * box.height * 0.3 + "px)";
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = -1;
    floor.stick.x = floor.stick.z = 0;
    knob.current!.style.transform = "";
  };
  return (
    <div
      className="ch-stick"
      role="group"
      aria-label={tr("Движение")}
      onPointerDown={(e) => {
        if (pointer.current !== -1) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={end}
      onPointerCancel={end}
      onPointerUp={end}
    >
      <span ref={knob} />
    </div>
  );
}
