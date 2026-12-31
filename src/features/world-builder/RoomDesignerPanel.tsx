import RoomFilePicker from "./RoomFilePicker";
import type { RealtimeSocket } from "../../realtime/protocol";
import { tr } from "../../i18n";
import PropStore from "../props/Store";
import { propReference } from "../props/catalog";
import { ROOM_OBJECT_LIMIT } from "./roomAssetInput";
import { useEffect, useRef, useState } from "react";
import { ROOM_ASSET_CATALOG, ROOM_ENVIRONMENTS } from "./catalog";
import { useExperienceCatalog } from "../../experiences/catalog";
import { inspectCommunityRelease } from "../../experiences/loader";
import type { RoomLocationPreset } from "./locationPresets";
import type { useRoomSync } from "./useRoomSync";
import { STARTER_COURSE } from "./starterCourse";
import type {
  RoomAssetInstance,
  RoomAssetKind,
  RoomEnvironmentId,
  RoomTransformMode,
} from "./types";
import type { Vector3Tuple } from "../../world/types";

type RoomDesignerPanelProps = {
  persistenceMode: "server" | "local" | "preview";
  socket?: RealtimeSocket | null;
  roomId?: string;
  sync: Pick<ReturnType<typeof useRoomSync>, "status" | "supportsLevels">;
  version: number;
  objects: RoomAssetInstance[];
  onSelectObject: (id: string | null) => void;
  selectedObject: RoomAssetInstance | null;
  environmentId: RoomEnvironmentId;
  transformMode: RoomTransformMode;
  onAddObject: (kind: RoomAssetKind) => void;
  onAddModelUrl: (url: string, name?: string) => void;
  onAddExperience: (releaseId: string, label: string, manifestUrl?: string) => void;
  onClose: () => void;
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
  onApplyPreset: (preset: RoomLocationPreset) => void;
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
              aria-label={label + " " + axis}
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
  { mode: "translate", label: tr("Move (W)") },
  { mode: "rotate", label: tr("Rotate (E)") },
  { mode: "scale", label: tr("Scale (R)") },
];

function GameCatalog({ onAdd }: { onAdd: RoomDesignerPanelProps["onAddExperience"] }) {
  const { entries, error, loading } = useExperienceCatalog();
  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [importError, setImportError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function placeCommunityGame() {
    if (pending.current || !url.trim()) return;
    const controller = new AbortController();
    pending.current = controller;
    setChecking(true);
    setImportError("");
    try {
      const release = await inspectCommunityRelease(url.trim(), controller.signal);
      if (controller.signal.aborted) return;
      onAdd(release.releaseId, release.title, release.manifestUrl);
      setUrl("");
    } catch (error) {
      if (!controller.signal.aborted) setImportError(error instanceof Error ? error.message : tr("Could not load release."));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  }
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">{tr("Games")}</h2>
      {error && <p role="status" className="text-sm text-amber-200">{error}</p>}
      {loading && <p role="status" className="text-sm text-white/70">{tr("Loading games…")}</p>}
      {!loading && !error && entries.length === 0 && <p className="text-sm text-white/70">{tr("No game releases available.")}</p>}
      {entries.map((game) => (
        <button key={game.releaseId} type="button" onClick={() => onAdd(game.releaseId, game.title)}
          className="block min-h-[44px] w-full rounded-lg border border-amber-200/30 bg-amber-300/10 px-3 text-left text-sm font-semibold text-amber-100">
          {tr("Place")} {game.title}
        </button>
      ))}
      <form onSubmit={(event) => { event.preventDefault(); void placeCommunityGame(); }}
        className="space-y-2 rounded-xl border border-white/15 p-3">
        <label htmlFor="game-manifest" className="text-sm font-semibold">{tr("Community game manifest URL")}</label>
        <input id="game-manifest" type="url" required maxLength={512} disabled={checking}
          placeholder={tr("https://…/manifest.json")} value={url}
          onChange={(event) => { setUrl(event.target.value); setImportError(""); }}
          className="w-full rounded-lg border border-white/20 bg-black/50 px-2 py-2 text-sm" />
        <button type="submit" disabled={checking || !url.trim()}
          className="min-h-[44px] w-full rounded-lg border border-amber-200/35 text-sm font-semibold text-amber-100 disabled:opacity-55">
          {checking ? tr("Checking release…") : tr("Verify and place")}
        </button>
        {importError && <p role="alert" className="text-sm text-amber-200">{importError}</p>}
      </form>
    </section>
  );
}

export default function RoomDesignerPanel({
  persistenceMode, socket, roomId,
  sync,
  version,
  objects,
  onSelectObject,
  selectedObject,
  environmentId,
  transformMode,
  onAddObject,
  onAddModelUrl,
  onAddExperience,
  onClose,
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
  const full = objects.length >= ROOM_OBJECT_LIMIT;
  const preview = persistenceMode === "preview";
  const canBuildLevel = !preview && (persistenceMode === "local" || sync.supportsLevels);
  const saveLabel = preview ? tr("Примерка · только у вас") : persistenceMode === "local" ? tr("Local draft")
    : sync.status === "saved" ? tr("Saved on server")
    : sync.status === "saving" ? tr("Saving…")
    : sync.status === "waiting" ? tr("Connecting…") : tr("Unsaved changes");
  const [modelUrl, setModelUrl] = useState("");
  const [modelImportError, setModelImportError] = useState<string | null>(null);

  const addModelFromUrl = () => {
    setModelImportError(null);
    try {
      if (modelUrl.startsWith("ekza:prop:")) throw new Error(tr("Pick furniture from Orbit Living."));
      onAddModelUrl(modelUrl);
      setModelUrl("");
    } catch (error) {
      setModelImportError(
        error instanceof Error ? error.message : tr("Could not add model.")
      );
    }
  };

  return (
    <aside className="fixed bottom-2 right-2 z-[2100] flex h-[48dvh] w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#111b19]/95 text-white shadow-2xl backdrop-blur md:bottom-4 md:right-4 md:top-4 md:h-auto md:w-[360px]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <div className="text-base font-semibold">{tr("Обустройство комнаты")}</div>
          <div
            className={
              persistenceMode === "local"
                ? "text-xs text-amber-200/80"
                : "text-xs text-white/55"
            }
          >
            {saveLabel} · {objects.length}/{ROOM_OBJECT_LIMIT}
          </div>
          {full && <p role="status" className="text-xs text-amber-200">
            {tr("Limit of")} {ROOM_OBJECT_LIMIT} {tr("objects reached. Remove one to add more.")}
          </p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80 hover:bg-white/10"
        >
          {tr("Close")}
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <fieldset disabled={full} className="min-w-0 space-y-3 disabled:opacity-50">
          {persistenceMode !== "local" && (
            <RoomFilePicker socket={socket} roomId={roomId} publish={!preview} add={onAddModelUrl} />
          )}
          {preview && <p className="text-xs leading-5 text-[#bed1bd]">{tr("Сохранять обстановку для всех могут владелец и редакторы после входа с кошельком.")}</p>}
          <details>
            <summary className="cursor-pointer text-xs font-semibold text-white/80">{tr("Add a 3D model by link")}</summary>
            <div className="rounded-xl border border-dashed border-white/15 bg-white/5 p-3">

              <div className="mt-2 flex gap-2">
                <input
                  id="room-model-url" aria-label={tr("Add a 3D model by link")}
                  type="url"
                  value={modelUrl}
                  onChange={(event) => setModelUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addModelFromUrl();
                    }
                  }}
                  placeholder={tr("https://… or ipfs://… (.glb / .gltf)")}
                  className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-cyan-300/50"
                />
                <button
                  type="button"
                  onClick={addModelFromUrl}
                  disabled={!modelUrl.trim()}
                  className="min-h-[40px] rounded-lg border border-cyan-300/35 px-3 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  {tr("Add")}
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-white/55">
                {tr("Use a public GLB or glTF file up to 16 MiB including textures. Everyone in the room receives the link. Files stay on the host.")}
              </p>
              {modelImportError ? (
                <p className="mt-2 text-xs leading-5 text-red-200">
                  {modelImportError}
                </p>
              ) : null}
            </div>
          </details>
        </fieldset>
        {objects.length > 0 && (
          <label className="block text-xs font-semibold">
            {tr("Room objects")}
            <select aria-label={tr("Room objects")} value={selectedObject?.id ?? ""}
              onChange={event => onSelectObject(event.target.value || null)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-white/20 bg-slate-950 px-2 text-sm">
              <option value="">{tr("Select an object")}</option>
              {objects.map((object, i) => (
                <option key={object.id} value={object.id}>
                  {i + 1}. {object.label}{object.physics === "spawn" ? (" " + tr("· Start")) : object.physics ? (" " + tr("· Solid")) : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            {tr("Transform")}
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
                    ? "bg-[#dfebd7] text-slate-950"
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
                  {tr("Selected:")} {selectedObject.label}
                </h2>
                <p className="mt-1 text-xs leading-5 text-white/55">
                  {tr("Select an object here or in the world.")}
                </p>
              </div>
              <div className="mt-2 flex w-full flex-col gap-2 sm:mt-0">
                <button
                  type="button"
                  disabled={full}
                  onClick={() => onDuplicateObject(selectedObject.id)}
                  className="min-h-[36px] rounded-lg border border-cyan-300/40 px-3 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  {tr("Duplicate")}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveObject(selectedObject.id)}
                  className="min-h-[36px] rounded-lg border border-red-400/40 px-3 text-xs font-semibold text-red-100 hover:bg-red-500/15"
                >
                  {tr("Delete")}
                </button>
              </div>
            </div>

            {!preview && selectedObject.kind === "cube" && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold">
                  {tr("Block behavior")}
                  <select
                    aria-label={tr("Block behavior")}
                    disabled={!canBuildLevel}
                    value={selectedObject.physics ?? "decor"}
                    onChange={event => {
                      const value = event.target.value;
                      onUpdateObject(selectedObject.id, {
                        physics: value === "solid" || value === "spawn" ? value : undefined,
                      });
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-white/20 bg-slate-950 px-2 text-sm disabled:opacity-50"
                  >
                    <option value="decor">{tr("Decoration")}</option>
                    <option value="solid">{tr("Solid platform or wall")}</option>
                    <option value="spawn">{tr("Starting platform")}</option>
                  </select>
                </label>
                <p className="text-xs leading-5 text-white/70">
                  {!canBuildLevel ? tr("Level editing requires a server that supports v3.")
                    : version < 3 ? tr("Adding physics upgrades this room to v3. Older editors will lose write access.")
                    : tr("Choosing a start flattens the block and makes it at least 2 × 2. The previous start stays solid.")}
                </p>
              </div>
            )}

            <VectorEditor
              label={tr("Position")}
              value={selectedObject.position}
              onChange={(position) =>
                onUpdateObject(selectedObject.id, { position })
              }
            />
            <VectorEditor
              label={tr("Rotation")}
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
              label={tr("Scale")}
              value={selectedObject.scale}
              step={0.1}
              onChange={(scale) => onUpdateObject(selectedObject.id, { scale })}
            />
            {selectedObject.kind === "link" ? (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
                  {tr("Link URL")}
                </div>
                <input
                  type="url"
                  value={selectedObject.linkUrl ?? ""}
                  onChange={(event) =>
                    onUpdateObject(selectedObject.id, {
                      linkUrl: event.target.value,
                    })
                  }
                  placeholder={tr("https://example.com")}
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
                  {tr("Open link in new tab")}
                </label>
                <p className="text-[11px] text-white/55">
                  {tr("New behavior: when a player enters the collider, the action uses this setting.")}
                </p>
              </div>
            ) : null}
            {selectedObject.kind === "model" ? (
              <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
                  {tr("Linked Model")}
                </div>
                <p className="text-xs leading-5 text-white/70">
                  {selectedObject.modelFileName ?? selectedObject.label}
                </p>
              </div>
            ) : null}
            {selectedObject.kind !== "model" && <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
                {tr("Color")}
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
            </div>}
          </section>
        ) : (
          <section className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-white/60">
            {tr("Add an asset, then select it in the world to edit its placement.")}
          </section>
        )}

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            {tr("Environment")}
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
                    ? "border-cyan-300/70 bg-[#dfebd7]/15"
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

        <fieldset disabled={full} className="min-w-0 space-y-5 disabled:opacity-50">
          <PropStore compact onPlace={id => onAddModelUrl(propReference(id))} />
          {!preview && <GameCatalog onAdd={onAddExperience} />}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
              {tr("Asset Browser")}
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

          </section>
        </fieldset>

        {objects.length === 0 && canBuildLevel && (
          <section className="space-y-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 p-3">
            <h2 className="text-sm font-semibold">{STARTER_COURSE.label}</h2>
            <p className="text-xs leading-5 text-cyan-50/80">
              {STARTER_COURSE.description} {tr("Close the builder and tap ↺ Start to play.")}
            </p>
            {version < 3 && (
              <p className="text-xs leading-5 text-amber-200">
                {tr("This upgrades the room to v3. Older editors will lose write access.")}
              </p>
            )}
            <button type="button" onClick={() => onApplyPreset(STARTER_COURSE)}
              className="min-h-[44px] w-full rounded-lg bg-[#dfebd7] px-3 text-sm font-semibold text-slate-950">
              {tr("Build starter course")}
            </button>
          </section>
        )}
        {!preview && <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white/60">
            {tr("Location Presets")}
          </h2>
          <div className="grid grid-cols-1 gap-2">
            {locationPresets.filter(preset => preset.state.version < 3).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className="min-h-[72px] rounded-xl border border-white/10 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
              >
                <div className="text-sm font-semibold">{preset.label}</div>
                <div className="mt-1 text-xs leading-5 text-white/60">
                  {preset.description}
                </div>
              </button>
            ))}
          </div>
        </section>}
      </div>

      {!preview && <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3">
        <button
          type="button"
          onClick={onSaveLocation}
          className="min-h-[44px] w-full rounded-xl bg-[#dfebd7] text-sm font-semibold text-slate-950 transition-colors hover:bg-white"
        >
          {tr("Save Location")}
        </button>
        <button
          type="button"
          onClick={onResetRoom}
          className="min-h-[44px] w-full rounded-xl border border-white/15 text-sm font-semibold text-white/80 hover:bg-white/10"
        >
          {tr("Reset Room")}
        </button>
      </div>}
    </aside>
  );
}
