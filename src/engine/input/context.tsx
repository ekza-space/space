import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";

import {
  createEngineInputStore,
  type EngineInputStore,
} from "./store";

const EngineInputContext = createContext<EngineInputStore | null>(null);

type EngineInputProviderProps = {
  children: ReactNode;
};

export function EngineInputProvider({ children }: EngineInputProviderProps) {
  const store = useMemo(() => createEngineInputStore(), []);
  return (
    <EngineInputContext.Provider value={store}>
      {children}
    </EngineInputContext.Provider>
  );
}

function useRequiredInputStore(): EngineInputStore {
  const store = useContext(EngineInputContext);
  if (!store) {
    throw new Error("useEngineInputStore must be used within EngineInputProvider");
  }
  return store;
}

export function useEngineInputStore(): EngineInputStore {
  return useRequiredInputStore();
}
