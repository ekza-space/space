import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import {
  createVirtualControlsStore,
  type VirtualControlsStore,
} from "./virtualControlsStore";

const VirtualControlsContext = createContext<VirtualControlsStore | null>(null);

export function VirtualControlsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const store = useMemo(() => createVirtualControlsStore(), []);
  return (
    <VirtualControlsContext.Provider value={store}>
      {children}
    </VirtualControlsContext.Provider>
  );
}

export function useVirtualControlsStore() {
  const store = useContext(VirtualControlsContext);
  if (!store) {
    throw new Error(
      "useVirtualControlsStore must be used within VirtualControlsProvider"
    );
  }
  return store;
}

