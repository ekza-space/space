import { KeyboardControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { ComponentProps, ReactNode } from "react";

type CanvasProps = Omit<ComponentProps<typeof Canvas>, "children">;
type KeyboardControlsProps = Omit<
  ComponentProps<typeof KeyboardControls>,
  "children" | "map"
>;

export type WorldViewportProps = {
  children: ReactNode;
  keyboardMap: ComponentProps<typeof KeyboardControls>["map"];
  canvasProps?: CanvasProps;
  keyboardControlsProps?: KeyboardControlsProps;
};

/**
 * Shared browser viewport boundary for an interactive R3F world.
 *
 * World content remains owned by each scene. This component only guarantees
 * that keyboard state and the Three canvas are composed in the same order for
 * every world entry point.
 */
export function WorldViewport({
  children,
  keyboardMap,
  canvasProps,
  keyboardControlsProps,
}: WorldViewportProps) {
  return (
    <KeyboardControls {...keyboardControlsProps} map={keyboardMap}>
      <Canvas {...canvasProps}>{children}</Canvas>
    </KeyboardControls>
  );
}
