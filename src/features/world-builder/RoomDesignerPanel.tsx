import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ROOM_ASSET_CATALOG, ROOM_ENVIRONMENTS } from "./catalog";
import type { RoomLocationPreset } from "./locationPresets";
import type {
  RoomAssetInstance,
  RoomAssetKind,
  RoomEnvironmentId,
  RoomTransformMode,
} from "./types";
import type { Vector3Tuple } from "../../world/types";

type RoomDesignerPanelProps = {
  open: boolean;
  objectCount: number;
  selectedObject: RoomAssetInstance | null;
  environmentId: RoomEnvironmentId;
  transformMode: RoomTransformMode;
  onAddObject: (kind: RoomAssetKind) => void;
  onAddModelFile: (file: File) => Promise<void> | void;
  onClose: () => void;
  onOpen: () => void;
  onDuplicateObject: (id: string) => void;
  onRemoveObject: (id: string) => void;
  onResetRoom: () => void;
  onSaveLocation: () => void;
  onSetEnvironment: (environmentId: RoomEnvironmentId) => void;
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
  undoSteps: number;
  onUndoStepsChange: (value: number) => void;
  onTransformModeChange: (mode: RoomTransformMode) => void;
  onUpdateObject: (id: string, patch: Partial<RoomAssetInstance>) => void;
  locationPresets: RoomLocationPreset[];
  onApplyPreset: (id: string) => void;
};

const updateVector = (
  value: Vector3Tuple,
  index: number,
  nextValue: number
): Vector3Tuple => {
  const next: Vector3Tuple = [...value];
  next[index] = Number.isFinite(nextValue) ? nextValue : 0;
  return next;
};

const radiansToDegrees = (value: number) => (value * 180) / Math.PI;
const degreesToRadians = (value: number) => (value * Math.PI) / 180;

function VectorEditor({
  label,
  value,
  onChange,
  step = 0.25,
  suffix,
  toDisplayValue = (nextValue) => nextValue,
  fromDisplayValue = (nextValue) => nextValue,
}: {
  label: string;
  value: Vector3Tuple;
  onChange: (next: Vector3Tuple) => void;
  step?: number;
  suffix?: string;
  toDisplayValue?: (value: number) => number;
  fromDisplayValue?: (value: number) => number;
}) {
  return (
    <div className="space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
        {label}
        {suffix ? <span className="ml-1 normal-case text-white/45">{suffix}</span> : null}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(["X", "Y", "Z"] as const).map((axis, index) => (
          <label key={axis} className="flex flex-col gap-1 text-[11px] text-white/60">
            {axis}
            <input
              type="number"
              step={step}
              value={Number(toDisplayValue(value[index]).toFixed(2))}
              onChange={(event) =>
                onChange(
                  updateVector(
                    value,
                    index,
                    fromDisplayValue(Number(event.target.value))
                  )
                )
              }
              className="min-h-[36px] rounded-lg border border-white/15 bg-black/50 px-2 text-sm text-white outline-none focus:border-white/50"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

const TRANSFORM_MODES: Array<{
  mode: RoomTransformMode;
  label: string;
}> = [
  { mode: "translate", label: "Move (W)" },
  { mode: "rotate", label: "Rotate (E)" },
  { mode: "scale", label: "Scale (R)" },
];

export default function RoomDesignerPanel({
  open,
  objectCount,
  selectedObject,
  environmentId,
  transformMode,
  onAddObject,
  onAddModelFile,
  onClose,
  onOpen,
  onDuplicateObject,
  onRemoveObject,
  onResetRoom,
  onSaveLocation,
  onSetEnvironment,
  canUndo,
  onUndo,
  canRedo,
  onRedo,
  undoSteps,
  onUndoStepsChange,
  onTransformModeChange,
  onUpdateObject,
  locationPresets,
  onApplyPreset,
}: RoomDesignerPanelProps) {
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const [modelImportError, setModelImportError] = useState<string | null>(null);
  const [modelImporting, setModelImporting] = useState(false);
  const [modelDragActive, setModelDragActive] = useState(false);

  const importModelFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      setModelImportError("Choose a .glb or .gltf model file.");
      return;
    }

    setModelImportError(null);
    setModelImporting(true);
    try {
      await onAddModelFile(file);
    } catch (error) {
      setModelImportError(
        error instanceof Error ? error.message : "Model import failed."
      );
    } finally {
      setModelImporting(false);
    }
  };

  const handleModelInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = Array.from(event.target.files ?? []);
    void importModelFile(file);
    event.target.value = "";
  };

  const handleModelDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setModelDragActive(false);
    const [file] = Array.from(event.dataTransfer.files ?? []);
    void importModelFile(file);
  };

  if (!open) {
    return (
      <div className="fixed right-4 top-24 z-[2100]">
        <button
          type="button"
          onClick={onOpen}
          className="min-h-[44px] rounded-xl border border-white/15 bg-black/70 px-4 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-black/85 focus:outline-none focus:ring-2 focus:ring-white/40"
        >
          Room Builder
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed bottom-4 right-4 top-24 z-[2100] flex w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-white/15 bg-black/80 text-white backdrop-blur">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <div className="text-sm font-semibold">Room Builder</div>
          <div className="text-xs text-white/55">
            Local demo storage, {objectCount} objects
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80 hover:bg-white/10"
        >
          Close
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            Environment
          </h2>
          <div className="space-y-2">
            {ROOM_ENVIRONMENTS.map((environment) => (
              <button
                key={environment.id}
                type="button"
                onClick={() => onSetEnvironment(environment.id)}
                className={[
                  "w-full rounded-xl border px-3 py-3 text-left transition-colors",
                  environmentId === environment.id
                    ? "border-cyan-300/70 bg-cyan-300/15"
                    : "border-white/10 bg-white/5 hover:bg-white/10",
                ].join(" ")}
              >
                <div className="text-sm font-semibold">{environment.label}</div>
                <div className="mt-1 text-xs leading-5 text-white/60">
                  {environment.description}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            Asset Browser
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {ROOM_ASSET_CATALOG.map((asset) => (
              <button
                key={asset.kind}
                type="button"
                onClick={() => onAddObject(asset.kind)}
                className="min-h-[88px] rounded-xl border border-white/10 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: asset.color }}
                  />
                  <span className="text-sm font-semibold">{asset.label}</span>
                </div>
                <div className="mt-2 text-xs leading-5 text-white/55">
                  {asset.description}
                </div>
              </button>
            ))}
          </div>
          <input
            ref={modelInputRef}
            type="file"
            accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
            onChange={handleModelInputChange}
            className="hidden"
          />
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setModelDragActive(true);
            }}
            onDragLeave={() => setModelDragActive(false)}
            onDrop={handleModelDrop}
            className={[
              "rounded-xl border border-dashed p-3 transition-colors",
              modelDragActive
                ? "border-cyan-300 bg-cyan-300/15"
                : "border-white/15 bg-white/5",
            ].join(" ")}
          >
            <button
              type="button"
              disabled={modelImporting}
              onClick={() => modelInputRef.current?.click()}
              className="min-h-[44px] w-full rounded-lg border border-cyan-300/35 px-3 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/15 disabled:opacity-50"
            >
              {modelImporting ? "Importing model..." : "Import .glb / .gltf"}
            </button>
            <p className="mt-2 text-xs leading-5 text-white/55">
              Pick a file from this computer or drop it here. It is saved into
              local demo storage with the room.
            </p>
            {modelImportError ? (
              <p className="mt-2 text-xs leading-5 text-red-200">
                {modelImportError}
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            Location Presets
          </h2>
          <div className="grid grid-cols-1 gap-2">
            {locationPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className="min-h-[72px] rounded-xl border border-white/10 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
              >
                <div className="text-sm font-semibold">{preset.label}</div>
                <div className="mt-1 text-xs leading-5 text-white/60">
                  {preset.description}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            Transform
          </h2>
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
            {TRANSFORM_MODES.map((option) => (
              <button
                key={option.mode}
                type="button"
                onClick={() => onTransformModeChange(option.mode)}
                className={[
                  "min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors",
                  transformMode === option.mode
                    ? "bg-cyan-300 text-slate-950"
                    : "text-white/70 hover:bg-white/10 hover:text-white",
                ].join(" ")}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {selectedObject ? (
          <section className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">
                  Selected: {selectedObject.label}
                </h2>
                <p className="mt-1 text-xs leading-5 text-white/55">
                  Click objects in the world or edit exact values here. Changes
                  auto-save to localStorage.
                </p>
              </div>
              <div className="mt-2 flex w-full flex-col gap-2 sm:mt-0">
                <button
                  type="button"
                  onClick={() => onDuplicateObject(selectedObject.id)}
                  className="min-h-[36px] rounded-lg border border-cyan-300/40 px-3 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/15"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveObject(selectedObject.id)}
                  className="min-h-[36px] rounded-lg border border-red-400/40 px-3 text-xs font-semibold text-red-100 hover:bg-red-500/15"
                >
                  Delete
                </button>
              </div>
            </div>

            <VectorEditor
              label="Position"
              value={selectedObject.position}
              onChange={(position) =>
                onUpdateObject(selectedObject.id, { position })
              }
            />
            <VectorEditor
              label="Rotation"
              value={selectedObject.rotation}
              step={1}
              suffix="degrees"
              toDisplayValue={radiansToDegrees}
              fromDisplayValue={degreesToRadians}
              onChange={(rotation) =>
                onUpdateObject(selectedObject.id, { rotation })
              }
            />
            <VectorEditor
              label="Scale"
              value={selectedObject.scale}
              step={0.1}
              onChange={(scale) => onUpdateObject(selectedObject.id, { scale })}
            />
            {selectedObject.kind === "link" ? (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
                  Link URL
                </div>
                <input
                  type="url"
                  value={selectedObject.linkUrl ?? ""}
                  onChange={(event) =>
                    onUpdateObject(selectedObject.id, {
                      linkUrl: event.target.value,
                    })
                  }
                  placeholder="https://example.com"
                  className="min-h-[36px] rounded-lg border border-white/15 bg-black/50 px-2 text-sm text-white outline-none focus:border-white/50"
                />
                <label className="flex cursor-pointer items-center gap-2 text-xs text-white/80">
                  <input
                    type="checkbox"
                    checked={selectedObject.openInNewTab ?? true}
                    onChange={(event) =>
                      onUpdateObject(selectedObject.id, {
                        openInNewTab: event.target.checked,
                      })
                    }
                  />
                  Open link in new tab
                </label>
                <p className="text-[11px] text-white/55">
                  New behavior: when a player enters the collider, the action
                  uses this setting.
                </p>
              </div>
            ) : null}
            {selectedObject.kind === "model" ? (
              <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
                  Imported Model
                </div>
                <p className="text-xs leading-5 text-white/70">
                  {selectedObject.modelFileName ?? selectedObject.label}
                </p>
              </div>
            ) : null}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
                Color
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={selectedObject.color}
                  onChange={(event) =>
                    onUpdateObject(selectedObject.id, {
                      color: event.target.value,
                    })
                  }
                  className="h-10 w-16 cursor-pointer rounded border border-white/30 bg-white/20"
                />
                <span className="text-xs text-white/70">
                  {selectedObject.color}
                </span>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-white/60">
            Add an asset, then select it in the world to edit its placement.
          </section>
        )}
      </div>

      <div className="space-y-2 border-t border-white/10 p-4">
        <button
          type="button"
          onClick={onSaveLocation}
          className="min-h-[44px] w-full rounded-xl bg-cyan-300 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-200"
        >
          Save Location
        </button>
        <button
          type="button"
          onClick={onResetRoom}
          className="min-h-[44px] w-full rounded-xl border border-white/15 text-sm font-semibold text-white/80 hover:bg-white/10"
        >
          Reset Demo Room
        </button>
      </div>
    </aside>
  );
}
