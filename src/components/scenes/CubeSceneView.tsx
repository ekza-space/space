import { tr } from "../../i18n";
import { Suspense, useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import { useSpaceProgram, type SpaceConfigView, type SpaceView } from "../../chain/space/useSpaceProgram";
import type { CubeSlotStatus } from "../3d/cube/CubeScene";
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
  slotStatus?: (globalId: number) => CubeSlotStatus;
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
  const { publicKey } = useWallet();
  const { fetchConfig, fetchAllSpaces } = useSpaceProgram();
  const [chainConfig, setChainConfig] = useState<SpaceConfigView | null>(null);
  const [chainSpaces, setChainSpaces] = useState<SpaceView[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchConfig(), fetchAllSpaces()])
      .then(([config, spaces]) => {
        if (cancelled) return;
        setChainConfig(config);
        setChainSpaces(spaces);
      })
      .catch((error) => console.warn("[cube] chain status unavailable", error));
    return () => {
      cancelled = true;
    };
  }, [fetchAllSpaces, fetchConfig]);

  const ownerById = useMemo(() => {
    const map = new Map<number, string>();
    for (const space of chainSpaces) map.set(space.spaceId, space.owner.toBase58());
    return map;
  }, [chainSpaces]);
  const me = publicKey?.toBase58();

  const slotStatus = useCallback(
    (globalId: number): CubeSlotStatus => {
      if (!chainConfig || globalId > chainConfig.totalSpaces) return "unavailable";
      const owner = ownerById.get(globalId);
      if (!owner) return "available";
      return owner === me ? "mine" : "taken";
    },
    [chainConfig, me, ownerById]
  );
  const selectedStatus = selectedSlot ? slotStatus(selectedSlot.globalId) : null;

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
            <span>{tr("Slot ID")}</span>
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
            <span>{tr("Visible layers")}</span>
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
              <option value={1}>{tr("1 layer (inner)")}</option>
              <option value={2}>{tr("2 layers")}</option>
              <option value={3}>{tr("3 layers")}</option>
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
            {layoutMode === "plane" ? tr("Return to Sphere") : tr("Transform to Plane")}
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
              {tr("Select")}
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
              {tr("Open World")}
            </button>
            {chainConfig && selectedSlot && (
              <div className="mt-2 text-xs text-white/70">
                {selectedStatus === "available" && (
                  <Link to={`/mint?space=${selectedSlot.globalId}`} className="text-cyan-200 underline underline-offset-4">
                    #{selectedSlot.globalId} {tr("· Test mint on devnet")}
                  </Link>
                )}
                {selectedStatus === "taken" && <span>#{selectedSlot.globalId} {tr("is owned")}</span>}
                {selectedStatus === "mine" && <span className="text-emerald-300">#{selectedSlot.globalId} {tr("is yours")}</span>}
                {selectedStatus === "unavailable" && (
                  <span className="text-white/50">#{selectedSlot.globalId} {tr("is outside the current collection (")}{chainConfig.totalSpaces} {tr("spaces)")}</span>
                )}
              </div>
            )}
            {chainConfig && (
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-white/60">
                <span><i className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: "#22d3ee" }} />{tr("available")}</span>
                <span><i className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: "#475569" }} />{tr("owned")}</span>
                <span><i className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: "#34d399" }} />{tr("yours")}</span>
                <span>{chainConfig.mintedSpaces}/{chainConfig.totalSpaces} {tr("minted")}</span>
              </div>
            )}
          </div>

          {selectedSlot?.globalId && (
            <div style={{ marginTop: 8, lineHeight: 1.3 }}>
              <div>
                <strong>{tr("Selected:")}</strong> #{selectedSlot.globalId}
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
            slotStatus={chainConfig ? slotStatus : undefined}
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
