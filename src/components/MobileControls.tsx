import { tr } from "../i18n";
import { useLayoutEffect, useMemo, useRef } from "react";
import type { PointerEvent } from "react";
import { flushSync } from "react-dom";
import { useEngineInputStore } from "../engine/input";
import { createMobileInput, KNOB_SIZE, PAD_SIZE } from "../utils/mobileInput";
import "./MobileControls.css";

// OrbitControls listens on document while dragging the scene. Pointer
// capture keeps the stick targeted, but its events still bubble there.
// Let each control handle its touch first, then isolate it from the camera.
function keepControlTouch(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType === "touch") event.stopPropagation();
}

type MobileControlsProps = {
  controlsEnabled: boolean;
  onOpenChat?: () => void;
  onFocusChatInput?: () => void;
};

export default function MobileControls({
  controlsEnabled,
  onOpenChat,
  onFocusChatInput,
}: MobileControlsProps) {
  const store = useEngineInputStore();

  const knob = useRef<HTMLDivElement>(null);
  const input = useMemo(() => createMobileInput(store, (x, y) => {
    if (knob.current) {
      knob.current.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    }
  }), [store]);

  useLayoutEffect(() => {
    if (!controlsEnabled) return;
    const onVisibility = () => {
      if (document.hidden) input.reset();
    };
    // Resizing the web view can switch layouts without an orientation event.
    const portrait = window.matchMedia("(orientation: portrait)");
    portrait.addEventListener("change", input.reset);
    window.addEventListener("blur", input.reset);
    window.addEventListener("pagehide", input.reset);
    window.addEventListener("orientationchange", input.reset);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      portrait.removeEventListener("change", input.reset);
      window.removeEventListener("blur", input.reset);
      window.removeEventListener("pagehide", input.reset);
      window.removeEventListener("orientationchange", input.reset);
      document.removeEventListener("visibilitychange", onVisibility);
      input.reset();
    };
  }, [controlsEnabled, input]);

  if (!controlsEnabled) return null;

  const openChat = () => {
    if (!onOpenChat) return;
    input.reset();
    // Focus while iOS still considers this a user gesture.
    flushSync(onOpenChat);
    onFocusChatInput?.();
  };

  return (
    <div
      className="mobile-controls"
      onPointerMove={keepControlTouch}
      onPointerUp={keepControlTouch}
      onPointerCancel={keepControlTouch}
    >
      <div
        className="relative rounded-full border border-white/20 bg-black/35 backdrop-blur"
        role="group"
        aria-label={tr("Movement joystick")}
        style={{ gridArea: "stick", width: PAD_SIZE, height: PAD_SIZE }}
        onPointerDown={(event) => input.down(event, event.currentTarget)}
        onPointerMove={input.move}
        onPointerUp={input.up}
        onPointerCancel={input.up}
        onLostPointerCapture={input.up}
      >
        <div
          ref={knob}
          className="absolute left-1/2 top-1/2 rounded-full bg-white/30"
          style={{
            width: KNOB_SIZE,
            height: KNOB_SIZE,
            transform: "translate(-50%, -50%)",
          }}
        />
      </div>

      {onOpenChat && (
        <button
          type="button"
          style={{ gridArea: "chat", justifySelf: "end" }}
          onClick={openChat}
          onPointerUp={(event) => {
            // Browsers can suppress click on a second finger while walking.
            if (event.pointerType === "touch" && !event.isPrimary) openChat();
          }}
          className="rounded-xl border border-white/20 bg-black/55 text-sm font-semibold text-white backdrop-blur active:bg-black/75"
        >
          {tr("Chat")}
        </button>
      )}
      <button
        type="button"
        style={{ gridArea: "jump" }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          input.jump();
        }}
        onClick={(event) => {
          // Keyboard and accessibility activation have no pointer press.
          if (event.detail === 0) input.jump();
        }}
        className="rounded-xl border border-white/20 bg-black/55 text-sm font-semibold text-white backdrop-blur active:bg-black/75"
      >
        {tr("Jump")}
      </button>
    </div>
  );
}
