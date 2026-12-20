import type { EngineInputStore } from "../engine/input/store";
import { EMPTY_INPUT_FRAME } from "../engine/types";

type Pointer = Pick<PointerEvent, "pointerId" | "clientX" | "clientY">;
type Pad = Pick<HTMLElement, "setPointerCapture" | "releasePointerCapture" | "hasPointerCapture" | "getBoundingClientRect">;
type Clock = {
  setTimeout: (callback: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

export const PAD_SIZE = 112;
export const KNOB_SIZE = 44;
const RADIUS = (PAD_SIZE - KNOB_SIZE) / 2;
const THRESHOLD = 0.35;

export function createMobileInput(
  store: EngineInputStore,
  moveKnob: (x: number, y: number) => void,
  clock: Clock = window
) {
  let owner: { id: number; pad: Pad; cx: number; cy: number } | null = null;
  let jumpTimer: number | undefined;

  const move = ({ pointerId, clientX, clientY }: Pointer) => {
    if (!owner || pointerId !== owner.id) return;
    const dx = clientX - owner.cx;
    const dy = clientY - owner.cy;
    const scale = Math.max(RADIUS, Math.hypot(dx, dy));
    const x = dx / scale;
    const y = dy / scale;
    moveKnob(x * RADIUS, y * RADIUS);

    const previous = store.get();
    const forward = y < -THRESHOLD;
    const backward = y > THRESHOLD;
    const left = x < -THRESHOLD;
    const right = x > THRESHOLD;
    if (previous.forward !== forward || previous.backward !== backward ||
        previous.left !== left || previous.right !== right) {
      store.patch({ forward, backward, left, right });
    }
  };

  const down = (event: Pointer, pad: Pad) => {
    if (owner) return;
    try {
      pad.setPointerCapture(event.pointerId);
    } catch {
      // If the pointer has already gone, we won't get a matching up event.
      return;
    }
    const rect = pad.getBoundingClientRect();
    owner = {
      id: event.pointerId, pad,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    move(event);
  };

  const release = () => {
    if (!owner) return;
    const { id, pad } = owner;
    owner = null;
    if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    moveKnob(0, 0);
  };

  const up = ({ pointerId }: Pick<Pointer, "pointerId">) => {
    if (pointerId !== owner?.id) return;
    release();
    store.set({ ...EMPTY_INPUT_FRAME, jump: store.get().jump });
  };

  const jump = () => {
    if (jumpTimer !== undefined) clock.clearTimeout(jumpTimer);
    store.patch({ jump: true });
    jumpTimer = clock.setTimeout(() => {
      jumpTimer = undefined;
      store.patch({ jump: false });
    }, 160);
  };

  const reset = () => {
    release();
    if (jumpTimer !== undefined) clock.clearTimeout(jumpTimer);
    jumpTimer = undefined;
    store.reset();
  };

  return { down, move, up, jump, reset };
}
