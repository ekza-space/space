import { createContext, useContext, type ComponentType } from "react";
import type { Practice } from "./piano/practice";
import type { XYZ } from "./kit";

// Only the full Space entry point installs an avatar provider. The bundled
// offline document never imports the remote avatar or account libraries.
export type SeatProps = {
  id?: string;
  at: XYZ;
  yaw?: number;
  size?: number;
  piano?: Practice;
  standing?: boolean;
  label?: boolean;
};
export const SeatContext = createContext<ComponentType<SeatProps> | null>(null);
export function useSeats() {
  return useContext(SeatContext);
}
