import { Physics } from "@react-three/rapier";
import { Suspense, type ComponentProps, type ReactNode } from "react";

import { WorldViewport, type WorldViewportProps } from "./WorldViewport";

type PhysicsProps = Omit<ComponentProps<typeof Physics>, "children">;

export type PhysicsWorldViewportProps = Omit<
  WorldViewportProps,
  "children"
> & {
  children: ReactNode;
  canvasChildren?: ReactNode;
  /** Replace the physics simulation while keeping the WebGL renderer alive. */
  worldKey?: string;
  physicsProps?: PhysicsProps;
  suspenseFallback?: ReactNode;
};

/**
 * Interactive world viewport whose simulated content shares one Rapier world.
 *
 * Lights, camera controls and visual-only environment nodes belong in
 * `canvasChildren`; simulated entities belong in `children`.
 */
export function PhysicsWorldViewport({
  children,
  canvasChildren,
  physicsProps,
  worldKey,
  suspenseFallback = null,
  ...viewportProps
}: PhysicsWorldViewportProps) {
  return (
    <WorldViewport {...viewportProps}>
      {canvasChildren}
      <Suspense key={worldKey} fallback={suspenseFallback}>
        <Physics {...physicsProps}>{children}</Physics>
      </Suspense>
    </WorldViewport>
  );
}
