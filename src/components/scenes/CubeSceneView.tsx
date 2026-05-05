import { Suspense, type ReactElement } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { FormEvent } from "react";
import type { SceneConfig, SelectedSlot } from "../../world/types";

import CosmoDust from "../3d/CosmoDust";
import CubeScene from "../3d/cube/CubeScene";
import Sphere from "../3d/Sphere";

type CubeSceneViewProps = {
  sceneConfig: SceneConfig;
  selectedSlot: SelectedSlot | null;
  cubeInputValue: string;
  visibleLayerCount: number;
  layoutMode: "surface" | "plane";
  onCubeInputChange: (value: string) => void;
  onVisibleLayerChange: (value: number) => void;
  onLayoutModeChange: (value: "surface" | "plane") => void;
  onSelectSlot: (slot: SelectedSlot) => void;
  onOpenWorld: (targetId?: string | number) => void;
  fallbackSpaceId?: string | number;
};

const CUBE_CAMERA_POSITION: [number, number, number] = [0, 0, 9];
const TypedCubeScene = CubeScene as (props: {
  activeGlobalId?: number;
  visibleLayerCount: number;
  layoutMode: "surface" | "plane";
  onSelectSlot: (slot: SelectedSlot) => void;
}) => ReactElement;

export default function CubeSceneView({
  sceneConfig,
  selectedSlot,
  cubeInputValue,
  visibleLayerCount,
  layoutMode,
  onCubeInputChange,
  onVisibleLayerChange,
  onLayoutModeChange,
  onSelectSlot,
  onOpenWorld,
  fallbackSpaceId,
}: CubeSceneViewProps) {
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = Number(cubeInputValue);
    if (!Number.isFinite(value) || value <= 0) return;
    onSelectSlot({ globalId: value });
  };

  const handleOpenWorld = () => {
    const targetId = selectedSlot?.globalId ?? fallbackSpaceId ?? 1;
    onOpenWorld(targetId);
  };

  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 16,
          bottom: 16,
          zIndex: 1200,
          pointerEvents: "auto",
          background: "rgba(0,0,0,0.75)",
          color: "white",
          padding: "14px 16px",
          borderRadius: 12,
          fontSize: 12,
          maxWidth: 320,
          boxShadow: "0 12px 30px rgba(0,0,0,0.55)",
          border: "1px solid rgba(148,163,184,0.4)",
          backdropFilter: "blur(10px)",
        }}
      >
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Slot ID</span>
            <input
              type="number"
              min="1"
              value={cubeInputValue}
              onChange={(e) => onCubeInputChange(e.target.value)}
              style={{
                width: 96,
                padding: "4px 6px",
                borderRadius: 6,
                border: "1px solid rgba(148,163,184,0.7)",
                background: "rgba(15,23,42,0.85)",
                color: "white",
                fontSize: 12,
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Visible layers</span>
            <select
              value={visibleLayerCount}
              onChange={(e) => onVisibleLayerChange(Number(e.target.value))}
              style={{
                width: 120,
                padding: "4px 6px",
                borderRadius: 6,
                border: "1px solid rgba(148,163,184,0.7)",
                background: "rgba(15,23,42,0.85)",
                color: "white",
                fontSize: 12,
              }}
            >
              <option value={1}>1 layer (inner)</option>
              <option value={2}>2 layers</option>
              <option value={3}>3 layers</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() =>
              onLayoutModeChange(layoutMode === "plane" ? "surface" : "plane")
            }
            style={{
              padding: "6px 10px",
              borderRadius: 999,
              border: "1px solid rgba(244,114,182,0.9)",
              background:
                "radial-gradient(circle at 0 0, rgba(244,114,182,0.35), rgba(15,23,42,0.95))",
              color: "#fbcfe8",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {layoutMode === "plane" ? "Return to Sphere" : "Transform to Plane"}
          </button>

          <div
            style={{
              display: "flex",
              gap: 8,
              justifyContent: "space-between",
              marginTop: 4,
            }}
          >
            <button
              type="submit"
              style={{
                flex: 1,
                padding: "6px 10px",
                borderRadius: 999,
                border: "1px solid rgba(34,197,94,0.9)",
                background:
                  "radial-gradient(circle at 0 0, rgba(34,197,94,0.35), rgba(15,23,42,0.95))",
                color: "#bbf7d0",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              Select
            </button>
            <button
              type="button"
              onClick={handleOpenWorld}
              style={{
                flex: 1,
                padding: "6px 10px",
                borderRadius: 999,
                border: "1px solid rgba(59,130,246,0.9)",
                background:
                  "radial-gradient(circle at 0 0, rgba(59,130,246,0.35), rgba(15,23,42,0.95))",
                color: "#bfdbfe",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              Open World
            </button>
          </div>

          {selectedSlot?.globalId && (
            <div style={{ marginTop: 8, lineHeight: 1.3 }}>
              <div>
                <strong>Selected:</strong> #{selectedSlot.globalId}
              </div>
            </div>
          )}
        </form>
      </div>

      <Canvas
        camera={{
          position: CUBE_CAMERA_POSITION,
          fov: 50,
          near: 0.05,
          far: 2000,
        }}
        style={{ backgroundColor: sceneConfig.background }}
        frameloop="always"
      >
        <CosmoDust />
        <OrbitControls makeDefault enablePan={false} enableZoom enableRotate />
        <ambientLight intensity={3} color="#E2E0F4" />
        <directionalLight position={[5, 5, 5]} intensity={1.2} />
        <Suspense fallback={null}>
          {/* <Sphere /> */}
          <TypedCubeScene
            activeGlobalId={selectedSlot?.globalId}
            visibleLayerCount={visibleLayerCount}
            layoutMode={layoutMode}
            onSelectSlot={(slot) => {
              onSelectSlot(slot);
              onCubeInputChange(String(slot.globalId));
            }}
          />
        </Suspense>
      </Canvas>
    </>
  );
}
