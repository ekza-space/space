export type VirtualKeys = {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
};

export const EMPTY_VIRTUAL_KEYS: VirtualKeys = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

export type VirtualControlsStore = {
  get: () => VirtualKeys;
  set: (next: VirtualKeys) => void;
  patch: (partial: Partial<VirtualKeys>) => void;
  reset: () => void;
  subscribe: (listener: () => void) => () => void;
};

export function createVirtualControlsStore(
  initial: VirtualKeys = EMPTY_VIRTUAL_KEYS
): VirtualControlsStore {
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
      state = EMPTY_VIRTUAL_KEYS;
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

