import { useEffect, useRef } from "react";
import type { Nightshift, Cue } from "./session";
// Short, locally synthesized effects. No recording or network access required.
// Duration, low-pass cutoff, playback rate and peak gain.
const clips: Record<Cue, [number, number, number, number]> = {
  automatic: [0.24, 4700, 1, 0.26],
  sniper: [0.65, 2900, 0.92, 0.34],
  support: [0.36, 3800, 1.13, 0.16],
  hostile: [0.21, 2400, 0.84, 0.10],
  reload: [0.09, 7300, 1.42, 0.12],
  blast: [1.25, 1150, 0.74, 0.46],
};

function armSound(s: Nightshift) {
  const ctx = new AudioContext();
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const channel = noise.getChannelData(0);
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
  s.cue = (cue) => {
    if (ctx.state !== "running") return;
    const [duration, cutoff, speed, gain] = clips[cue];
    const hit = (at: number, peak: number) => {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const level = ctx.createGain();
      src.buffer = noise;
      src.playbackRate.value = speed;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoff, at);
      filter.frequency.exponentialRampToValueAtTime(190, at + duration);
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(peak, at + 0.003);
      level.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      src.connect(filter).connect(level).connect(ctx.destination);
      src.start(at, Math.random() * 0.15);
      src.stop(at + duration);
    };
    hit(ctx.currentTime, gain);
    if (cue === "reload") hit(ctx.currentTime + 0.19, gain * 0.75);
  };
  return ctx;
}

function unlock(target: HTMLElement | null) {
  if (target && document.pointerLockElement === target) document.exitPointerLock();
}

export function useInput(s: Nightshift, mobile: boolean, enabled: boolean) {
  const area = useRef<HTMLElement>(null);
  const context = useRef<AudioContext | undefined>(undefined);
  const sound = () => {
    if (!s.sound || !window.AudioContext) return;
    try {
      const ctx = (context.current ??= armSound(s));
      if (ctx.state !== "running") void ctx.resume().catch(() => {});
    } catch {
      /* Sound is optional on restricted WebViews. */
    }
  };
  const start = () => {
    if (!enabled) return;
    sound();
    s.start();
    lock();
  };
  const lock = () => {
    if (!mobile && area.current?.requestPointerLock) {
      try {
        const request = area.current.requestPointerLock();
        if (request) void request.catch(() => {});
      } catch {
        /* A held mouse button can also turn the camera. */
      }
    }
  };
  useEffect(() => {
    const root = area.current;
    return () => {
      unlock(root);
      s.cue = undefined;
      void context.current?.close();
      context.current = undefined;
    };
  }, [s]);
  useEffect(() => {
    if (!enabled) s.pause();
    if (s.mode !== "live") unlock(area.current);
  }, [s, enabled, s.mode]);
  useEffect(() => {
    const root = area.current!;
    const keys = new Set<string>();
    let locked = document.pointerLockElement === root;
    function walk() {
      s.walk = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
      s.strafe = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
      s.sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
    }
    function stop() {
      keys.clear();
      s.pause();
    }
    function key(e: KeyboardEvent) {
      if (!enabled || s.mode !== "live" || e.metaKey || e.ctrlKey || e.altKey) return;
      const code = e.code;
      if (
        ![
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ShiftLeft",
          "ShiftRight",
          "Space",
          "KeyQ",
          "KeyR",
          "KeyG",
          "Digit1",
          "Digit2",
          "Digit3",
          "Escape",
          "KeyP",
        ].includes(code)
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "keyup") {
        keys.delete(code);
        walk();
        return;
      }
      if (e.repeat) return;
      keys.add(code);
      walk();
      switch (code) {
        case "Escape":
        case "KeyP":
          stop();
          break;
        case "KeyG":
        case "Digit3":
          s.toss();
          break;
        case "KeyR":
          s.load();
          break;
        case "KeyQ":
          s.select(s.active ? 0 : 1);
          break;
        case "Digit1":
          s.select(0);
          break;
        case "Digit2":
          s.select(1);
          break;
        case "Space":
          s.jump();
          break;
      }
    }
    function move(e: MouseEvent) {
      if (!enabled || mobile || s.mode !== "live") return;
      if (document.pointerLockElement === root || e.buttons) s.look(e.movementX * 0.00235, e.movementY * 0.00235);
    }
    function press(e: MouseEvent) {
      if (
        !enabled ||
        mobile ||
        s.mode !== "live" ||
        !(e.target instanceof Element) ||
        !root.contains(e.target) ||
        e.target.closest("button")
      )
        return;
      e.preventDefault();
      if (s.online && !document.pointerLockElement) lock();
      if (e.button === 0) {
        s.trigger = true;
        s.fire();
      }
      if (e.button === 2) s.aiming = true;
    }
    function release(e: MouseEvent) {
      if (mobile) return;
      if (e.button === 0) s.trigger = false;
      if (e.button === 2) s.aiming = false;
    }
    function lockChange() {
      if (locked && document.pointerLockElement !== root) stop();
      locked = document.pointerLockElement === root;
      if (locked && s.mode !== "live") unlock(root);
    }
    function hidden() {
      if (document.hidden) stop();
    }
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener("mousemove", move);
    window.addEventListener("mousedown", press);
    window.addEventListener("mouseup", release);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", hidden);
    document.addEventListener("pointerlockchange", lockChange);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mousedown", press);
      window.removeEventListener("mouseup", release);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", hidden);
      document.removeEventListener("pointerlockchange", lockChange);
      s.release();
    };
  }, [s, mobile, enabled, s.mode]);
  return { area, start, sound };
}
