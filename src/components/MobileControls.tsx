import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { useVirtualControlsStore } from "./input/VirtualControlsContext";
import { EMPTY_VIRTUAL_KEYS } from "./input/virtualControlsStore";

type MobileControlsProps = {
  controlsEnabled: boolean;
  chatOpen: boolean;
  onOpenChat: () => void;
  onFocusChatInput: () => void;
};

export default function MobileControls({
  controlsEnabled,
  chatOpen,
  onOpenChat,
  onFocusChatInput,
}: MobileControlsProps) {
  const store = useVirtualControlsStore();

  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const padCenterRef = useRef({ x: 0, y: 0 });
  const padRef = useRef<HTMLDivElement | null>(null);
  const jumpTimeoutRef = useRef<number | null>(null);

  const sizes = useMemo(() => {
    const pad = 112;
    const knobSize = 44;
    const radius = (pad - knobSize) / 2;
    return { pad, knobSize, radius };
  }, []);

  useEffect(() => {
    if (!controlsEnabled) {
      store.patch({
        forward: false,
        backward: false,
        left: false,
        right: false,
      });
      setKnob((prev) => ({ ...prev, x: 0, y: 0, active: false }));
    }
  }, [controlsEnabled, store]);

  const setFromVector = (vx: number, vy: number) => {
    // vx,vy in [-1..1]; -vy is forward (up on the stick).
    const threshold = 0.35;
    store.patch({
      forward: controlsEnabled ? vy < -threshold : false,
      backward: controlsEnabled ? vy > threshold : false,
      left: controlsEnabled ? vx < -threshold : false,
      right: controlsEnabled ? vx > threshold : false,
    });
  };

  const handlePadDown = (event: React.PointerEvent) => {
    if (!controlsEnabled) return;
    const el = padRef.current;
    if (!el) return;

    el.setPointerCapture(event.pointerId);
    const rect = el.getBoundingClientRect();
    padCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setKnob((prev) => ({ ...prev, active: true }));
    handlePadMove(event);
  };

  const handlePadMove = (event: React.PointerEvent) => {
    if (!controlsEnabled) return;
    const { x: cx, y: cy } = padCenterRef.current;
    const dx = event.clientX - cx;
    const dy = event.clientY - cy;

    const dist = Math.sqrt(dx * dx + dy * dy);
    const clamped = Math.min(dist, sizes.radius);
    const scale = dist > 0 ? clamped / dist : 0;
    const nx = dx * scale;
    const ny = dy * scale;

    const vx = sizes.radius > 0 ? nx / sizes.radius : 0;
    const vy = sizes.radius > 0 ? ny / sizes.radius : 0;

    setKnob({ x: nx, y: ny, active: true });
    setFromVector(vx, vy);
  };

  const handlePadUp = (event: React.PointerEvent) => {
    const el = padRef.current;
    if (el) {
      try {
        el.releasePointerCapture(event.pointerId);
      } catch {
        // no-op
      }
    }
    setKnob({ x: 0, y: 0, active: false });
    store.patch({ ...EMPTY_VIRTUAL_KEYS, jump: store.get().jump });
  };

  const handleJump = () => {
    if (!controlsEnabled) return;
    if (jumpTimeoutRef.current) {
      window.clearTimeout(jumpTimeoutRef.current);
    }
    store.patch({ jump: true });
    jumpTimeoutRef.current = window.setTimeout(() => {
      store.patch({ jump: false });
      jumpTimeoutRef.current = null;
    }, 160);
  };

  return (
    <div
      className="fixed inset-0 pointer-events-none"
      style={{
        zIndex: 9999,
        // Make sure iOS doesn't treat this as a scroll surface.
        touchAction: "none",
      }}
    >
      {/* Left joystick */}
      <div
        className="pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-[calc(env(safe-area-inset-left)+1rem)]"
        style={{ touchAction: "none" }}
      >
        <div
          ref={padRef}
          className="relative rounded-full border border-white/20 bg-black/35 backdrop-blur backdrop-filter"
          style={{ width: sizes.pad, height: sizes.pad }}
          onPointerDown={handlePadDown}
          onPointerMove={(e) => {
            if (knob.active) handlePadMove(e);
          }}
          onPointerUp={handlePadUp}
          onPointerCancel={handlePadUp}
        >
          <div
            className="absolute left-1/2 top-1/2 rounded-full bg-white/25"
            style={{
              width: sizes.knobSize,
              height: sizes.knobSize,
              transform: `translate(-50%, -50%) translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Right buttons */}
      <div className="pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-[calc(env(safe-area-inset-right)+1rem)] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            onOpenChat();
            window.setTimeout(() => onFocusChatInput(), 0);
          }}
          className="rounded-xl border border-white/15 bg-black/55 px-4 py-3 text-sm font-semibold text-white/90 backdrop-blur backdrop-filter active:bg-black/70"
        >
          {chatOpen ? "Chat" : "Chat"}
        </button>
        <button
          type="button"
          onClick={handleJump}
          className="rounded-xl border border-white/15 bg-black/55 px-4 py-3 text-sm font-semibold text-white/90 backdrop-blur backdrop-filter active:bg-black/70"
        >
          Jump
        </button>
      </div>
    </div>
  );
}

