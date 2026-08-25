import {
  EMPTY_INPUT_FRAME,
  type EngineInputFrame,
} from "../types";

export type EngineInputStore = {
  get: () => EngineInputFrame;
  set: (next: EngineInputFrame) => void;
  patch: (partial: Partial<EngineInputFrame>) => void;
  reset: () => void;
  subscribe: (listener: () => void) => () => void;
};

export function createEngineInputStore(
  initial: EngineInputFrame = EMPTY_INPUT_FRAME
): EngineInputStore {
  let state = initial;
  const listeners = new Set<() => void>();

  const emit = () => {
    listeners.forEach((listener) => listener());
  };

  return {
    get: () => state,
    set: (next) => {
      state = next;
      emit();
    },
    patch: (partial) => {
      state = { ...state, ...partial };
      emit();
    },
    reset: () => {
      state = EMPTY_INPUT_FRAME;
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
