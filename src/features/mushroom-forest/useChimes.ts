import { useEffect, useRef } from "react";
import { playCollectSound, playSproutSound } from "../../utils/plantSounds";
import type { ForestSession } from "./session";

export function useChimes(session: ForestSession, enabled: boolean) {
  const context = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!enabled || !window.AudioContext) return;
    // WebKit needs a user gesture. Never queue sounds before the first one.
    const unlock = () => {
      try {
        const ctx = (context.current ??= new AudioContext());
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      } catch {
        /* Sound is optional. */
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    let last = session.snapshot().last;
    const off = session.subscribe(() => {
      const next = session.snapshot().last;
      const ctx = context.current;
      if (next === last) return;
      last = next;
      if (!next || ctx?.state !== "running") return;
      if (next.watered) playSproutSound(ctx, ctx.destination);
      else playCollectSound(ctx, ctx.destination);
    });
    return () => {
      off();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      void context.current?.close().catch(() => {});
      context.current = null;
    };
  }, [session, enabled]);
}
