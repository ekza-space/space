import { useLayoutEffect, useMemo, useRef } from "react";
import { flushSync } from "react-dom";
import { useEngineInputStore } from "../engine/input";
import { createMobileInput, KNOB_SIZE, PAD_SIZE } from "../utils/mobileInput";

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
    window.addEventListener("blur", input.reset);
    window.addEventListener("pagehide", input.reset);
    window.addEventListener("orientationchange", input.reset);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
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
      className="fixed inset-0 pointer-events-none"
      style={{
        zIndex: 8900,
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
          className="relative rounded-full border border-white/20 bg-black/35 backdrop-blur backdrop-filter"
          role="group"
          aria-label="Movement joystick"
          style={{ width: PAD_SIZE, height: PAD_SIZE }}
          onPointerDown={(event) => input.down(event, event.currentTarget)}
          onPointerMove={input.move}
          onPointerUp={input.up}
          onPointerCancel={input.up}
          onLostPointerCapture={input.up}
        >
          <div
            ref={knob}
            className="absolute left-1/2 top-1/2 rounded-full bg-white/25"
            style={{
              width: KNOB_SIZE,
              height: KNOB_SIZE,
              transform: "translate(-50%, -50%)",
            }}
          />
        </div>
      </div>

      {/* Right buttons */}
      <div className="pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-[calc(env(safe-area-inset-right)+1rem)] flex flex-col gap-2">
        {onOpenChat && <button
          type="button"
          onClick={openChat}
          onPointerUp={(event) => {
            // Browsers can suppress click on a second finger while walking.
            if (event.pointerType === "touch" && !event.isPrimary) openChat();
          }}
          className="rounded-xl border border-white/15 bg-black/55 px-4 py-3 text-sm font-semibold text-white/90 backdrop-blur backdrop-filter active:bg-black/70"
        >
          Chat
        </button>}
        <button
          type="button"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            input.jump();
          }}
          onClick={(event) => {
            // Keyboard and accessibility activation have no pointer press.
            if (event.detail === 0) input.jump();
          }}
          className="rounded-xl border border-white/15 bg-black/55 px-4 py-3 text-sm font-semibold text-white/90 backdrop-blur backdrop-filter active:bg-black/70"
        >
          Jump
        </button>
      </div>
    </div>
  );
}
