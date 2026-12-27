import { tr } from "../../i18n";
import { roomFile } from "./roomFiles";
import { referencedProp } from "../props/catalog";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildRoomLevel, patchRoomObject } from "./level";
import { modelLabelFromUrl, normalizeModelUrl, roomLabel, ROOM_OBJECT_LIMIT } from "./roomAssetInput";
import { getAssetDefinition } from "./catalog";
import {
  createDefaultRoomProgramState,
  loadRoomBuilderSettings,
  loadRoomProgramState,
  loadPendingRoomEdit,
  saveRoomProgramState,
} from "./storage";
import type { RoomLocationPreset } from "./locationPresets";
import type {
  RoomAssetInstance,
  RoomAssetKind,
  RoomEnvironmentId,
  RoomProgramState,
} from "./types";
import type { Vector3Tuple } from "../../world/types";

type RoomObjectUpdateOptions = {
  pushHistory?: boolean;
};

type UseRoomProgramOptions = {
  undoSteps?: number;
  temporary?: boolean;
};

const createObjectId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `asset-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const duplicatePositionOffset: Vector3Tuple = [0.75, 0, 0];

const nextPosition = (index: number): Vector3Tuple => {
  const column = index % 5;
  const row = Math.floor(index / 5);
  return [(column - 2) * 2, 1, -4 - row * 2];
};

const touchRoomState = (state: RoomProgramState): RoomProgramState => ({
  ...state,
  updatedAt: Math.max(Date.now(), state.updatedAt + 1),
});

const normalizeRoomState = (state: RoomProgramState): RoomProgramState => ({
  ...createDefaultRoomProgramState(),
  ...state,
  objects: Array.isArray(state.objects) ? state.objects : [],
  updatedAt: Number.isFinite(state.updatedAt) ? state.updatedAt : Date.now(),
});

const cloneRoomState = (state: RoomProgramState): RoomProgramState => ({
  ...state,
  objects: state.objects.map((object) => ({ ...object })),
});

const normalizeUndoLimit = (value: number | undefined): number => {
  if (!Number.isFinite(value as number)) return 20;
  return Math.max(1, Math.min(200, Math.floor(value as number)));
};

function initialProgram(roomId: string, temporary?: boolean) {
  if (temporary) return { roomId, state: createDefaultRoomProgramState(), local: false };
  const pending = loadPendingRoomEdit(roomId);
  return { roomId, state: pending ?? loadRoomProgramState(roomId), local: !!pending };
}

export function useRoomProgram(
  roomId?: string,
  options: UseRoomProgramOptions = {}
) {
  const storageRoomId = roomId || "default";
  const [program, setProgram] = useState(() => initialProgram(storageRoomId, options.temporary));
  const { state, roomId: loadedRoomId } = program;
  const [history, setHistory] = useState<RoomProgramState[]>([]);
  const [redoStack, setRedoStack] = useState<RoomProgramState[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [isTransforming, setIsTransforming] = useState(false);
  const lastStateRef = useRef(state);
  const preview = useRef<{ id: string; patch: Partial<RoomAssetInstance> } | null>(null);

  const setLocalState = useCallback((update: RoomProgramState | ((prev: RoomProgramState) => RoomProgramState)) => {
    const prev = lastStateRef.current;
    const next = typeof update === "function" ? update(prev) : update;
    if (next === prev) return;
    lastStateRef.current = next;
    setProgram({ roomId: storageRoomId, state: next, local: true });
  }, [storageRoomId]);
  const historyRef = useRef<RoomProgramState[]>([]);
  const redoStackRef = useRef<RoomProgramState[]>([]);
  const [undoLimit, setUndoLimit] = useState(
    () =>
      normalizeUndoLimit(
        options.undoSteps ?? loadRoomBuilderSettings().undoSteps
      )
  );

  useEffect(() => {
    setUndoLimit(normalizeUndoLimit(options.undoSteps));
  }, [options.undoSteps]);

  useEffect(() => {
    const nextHistory = historyRef.current.slice(0, undoLimit);
    const nextRedoStack = redoStackRef.current.slice(0, undoLimit);
    historyRef.current = nextHistory;
    redoStackRef.current = nextRedoStack;
    setHistory(nextHistory);
    setRedoStack(nextRedoStack);
  }, [undoLimit]);

  useLayoutEffect(() => {
    if (storageRoomId === loadedRoomId) return;
    const next = initialProgram(storageRoomId, options.temporary);
    lastStateRef.current = next.state;
    preview.current = null;
    setIsTransforming(false);
    setProgram(next);
    setSelectedObjectId(null);
    setHistory([]);
    setRedoStack([]);
    historyRef.current = [];
    redoStackRef.current = [];
  }, [storageRoomId, loadedRoomId, options.temporary]);

  useEffect(() => {
    // A speculative v3 upgrade must not shadow a v1/v2 room if discarded.
    // The sync queue keeps it in sessionStorage until the server confirms it.
    if (options.temporary || (program.local && state.version === 3)) return;
    if (loadedRoomId === storageRoomId) saveRoomProgramState(storageRoomId, state);
  }, [state, storageRoomId, loadedRoomId, program.local, options.temporary]);

  const applyWithHistory = useCallback(
    (
      updater: (prev: RoomProgramState) => RoomProgramState,
      shouldPushHistory: boolean
    ) => {
      setLocalState((prev) => {
        const updated = updater(prev);
        // Reset, preset, and undo may remove the last placement, but the server
        // rejects downgrades to protect fields unknown to older editors.
        const next = updated.version < prev.version
          ? { ...updated, version: prev.version }
          : updated;
        if (shouldPushHistory && next !== prev) {
          const nextHistory = [cloneRoomState(prev), ...historyRef.current].slice(
            0,
            undoLimit
          );
          historyRef.current = nextHistory;
          setHistory(nextHistory);
          redoStackRef.current = [];
          setRedoStack([]);
        }
        return next;
      });
    },
    [undoLimit, setLocalState]
  );

  const level = useMemo(() => buildRoomLevel(state), [state]);
  const selectedObject = useMemo(
    () => state.objects.find((object) => object.id === selectedObjectId) ?? null,
    [selectedObjectId, state.objects]
  );

  const setEnvironment = useCallback(
    (environmentId: RoomEnvironmentId) => {
      applyWithHistory(
        (prev) => touchRoomState({ ...prev, environmentId }),
        true
      );
    },
    [applyWithHistory]
  );

  const addObject = useCallback(
    (kind: RoomAssetKind) => {
      const definition = getAssetDefinition(kind);
      if (!definition || lastStateRef.current.objects.length >= ROOM_OBJECT_LIMIT) return;

      applyWithHistory((prev) => {
        const object: RoomAssetInstance = {
          id: createObjectId(),
          kind,
          label: definition.label,
          position: nextPosition(prev.objects.length),
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          color: definition.color,
          openInNewTab: kind === "link" ? true : undefined,
        };
        setSelectedObjectId(object.id);
        return touchRoomState({ ...prev, objects: [...prev.objects, object] });
      }, true);
    },
    [applyWithHistory]
  );

  const addModelUrl = useCallback(
    (rawUrl: string, fileName?: string) => {
      if (lastStateRef.current.objects.length >= ROOM_OBJECT_LIMIT) return;
      const prop = referencedProp(rawUrl);
      const file = fileName && (roomFile(rawUrl) || /^ekza:asset:[a-f0-9]{64}$/.test(rawUrl));
      const modelUrl = prop || file ? rawUrl : normalizeModelUrl(rawUrl);
      if (!modelUrl) {
        throw new Error(tr("Use a public HTTPS or IPFS link without credentials, up to 512 bytes."));
      }

      const label = file ? roomLabel(fileName!.replace(/\.glb$/i, "").trim()) || tr("Model")
        : prop?.title ?? modelLabelFromUrl(modelUrl);
      applyWithHistory((prev) => {
        const object: RoomAssetInstance = {
          id: createObjectId(),
          kind: "model",
          label,
          position: file ? [((prev.objects.length % 5 + 2) % 5 - 2) * 2.5, -1.7, -3 - Math.floor(prev.objects.length / 5) * 2.5]
            : prop ? [((prev.objects.length % 5) - 2) * 3, 0, -4 - Math.floor(prev.objects.length / 5) * 3] : nextPosition(prev.objects.length),
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          color: "#e2e8f0",
          modelDataUrl: modelUrl,
          modelFileName: label,
        };
        setSelectedObjectId(object.id);
        return touchRoomState({ ...prev, objects: [...prev.objects, object] });
      }, true);
    },
    [applyWithHistory]
  );

  const addExperience = useCallback((releaseId: string, label: string, manifestUrl?: string) => {
    if (lastStateRef.current.objects.length >= ROOM_OBJECT_LIMIT || !/^[0-9a-f]{64}$/.test(releaseId)) return;
    const id = createObjectId();
    setSelectedObjectId(id);
    applyWithHistory((prev) => {
      const object: RoomAssetInstance = {
        id, kind: "experience", releaseId, manifestUrl, label: roomLabel(label),
        position: nextPosition(prev.objects.length), rotation: [0, 0, 0],
        scale: [1, 1, 1], color: "#ffc478",
      };
      return touchRoomState({ ...prev, version: 2, objects: [...prev.objects, object] });
    }, true);
  }, [applyWithHistory]);

  const duplicateObject = useCallback(
    (id: string) => {
      applyWithHistory((prev) => {
        const source = prev.objects.find((item) => item.id === id);
        if (!source || prev.objects.length >= ROOM_OBJECT_LIMIT) return prev;

        const duplicated: RoomAssetInstance = {
          ...source,
          physics: source.physics === "spawn" ? "solid" : source.physics,
          id: createObjectId(),
          position: [
            source.position[0] + duplicatePositionOffset[0],
            source.position[1] + duplicatePositionOffset[1],
            source.position[2] + duplicatePositionOffset[2],
          ],
          openInNewTab: source.openInNewTab,
        };

        setSelectedObjectId(duplicated.id);
        return touchRoomState({
          ...prev,
          objects: [...prev.objects, duplicated],
        });
      }, true);
    },
    [applyWithHistory]
  );

  const updateObject = useCallback(
    (
      id: string,
      patch: Partial<RoomAssetInstance>,
      options: RoomObjectUpdateOptions = {}
    ) => {
      // Drei already moves the live Three.js group. Keep only the last patch
      // until mouseup/pointercancel/blur, without cloning or saving the room.
      if (options.pushHistory === false) {
        preview.current = { id, patch };
        return;
      }
      applyWithHistory(
        (prev) => ({
          ...touchRoomState(prev),
          version: patch.physics ? 3 : prev.version,
          objects: patchRoomObject(prev.objects, id, patch),
        }),
        true
      );
    },
    [applyWithHistory]
  );

  const removeObject = useCallback(
    (id: string) => {
      applyWithHistory(
        (prev) =>
          touchRoomState({
            ...prev,
            objects: prev.objects.filter((object) => object.id !== id),
          }),
        true
      );
      setSelectedObjectId((current) => (current === id ? null : current));
    },
    [applyWithHistory]
  );

  const resetRoom = useCallback(() => {
    applyWithHistory(
      () => touchRoomState(createDefaultRoomProgramState()),
      true
    );
    setSelectedObjectId(null);
  }, [applyWithHistory]);

  const applyPreset = useCallback(
    (preset: RoomLocationPreset) => {
      applyWithHistory(
        () =>
          touchRoomState({
            ...createDefaultRoomProgramState(),
            ...preset.state,
            objects: Array.isArray(preset.state.objects)
              ? preset.state.objects
              : [],
          }),
        true
      );
      setSelectedObjectId(null);
    },
    [applyWithHistory]
  );

  const saveLocation = useCallback(() => {
    setLocalState((prev) => touchRoomState(prev));
  }, [setLocalState]);

  const beginObjectTransform = useCallback(() => {
    preview.current = null;
    setIsTransforming(true);
  }, []);

  const commitTransform = useCallback(() => {
    const final = preview.current;
    preview.current = null;
    setIsTransforming(false);
    if (final) updateObject(final.id, final.patch);
  }, [updateObject]);

  const canUndo = history.length > 0;
  const canRedo = redoStack.length > 0;
  const undo = useCallback(() => {
    if (isTransforming) return;
    if (historyRef.current.length === 0) return;

    const [previousState, ...restHistory] = historyRef.current;
    historyRef.current = restHistory;
    setHistory(restHistory);

    const nextRedoStack = [
      cloneRoomState(lastStateRef.current),
      ...redoStackRef.current,
    ].slice(0, undoLimit);
    redoStackRef.current = nextRedoStack;
    setRedoStack(nextRedoStack);

    setSelectedObjectId((currentSelected) =>
      currentSelected &&
      previousState.objects.some((object) => object.id === currentSelected)
        ? currentSelected
        : null
    );
    setLocalState(touchRoomState({ ...previousState, version: lastStateRef.current.version }));
  }, [isTransforming, undoLimit, setLocalState]);

  const redo = useCallback(() => {
    if (isTransforming) return;
    if (redoStackRef.current.length === 0) return;

    const [nextState, ...restRedoStack] = redoStackRef.current;
    redoStackRef.current = restRedoStack;
    setRedoStack(restRedoStack);

    const nextHistory = [
      cloneRoomState(lastStateRef.current),
      ...historyRef.current,
    ].slice(0, undoLimit);
    historyRef.current = nextHistory;
    setHistory(nextHistory);

    setSelectedObjectId((currentSelected) =>
      currentSelected &&
      nextState.objects.some((object) => object.id === currentSelected)
        ? currentSelected
        : null
    );
    setLocalState(touchRoomState({ ...nextState, version: lastStateRef.current.version }));
  }, [isTransforming, undoLimit, setLocalState]);

  const replaceState = useCallback((nextState: RoomProgramState) => {
    const normalized = normalizeRoomState(nextState);
    lastStateRef.current = normalized;
    setProgram({ roomId: storageRoomId, state: normalized, local: false });
    setHistory([]);
    setRedoStack([]);
    historyRef.current = [];
    redoStackRef.current = [];
    setSelectedObjectId((current) =>
      current && normalized.objects.some((object) => object.id === current)
        ? current
        : null
    );
  }, [storageRoomId]);

  return {
    level,
    duplicateObject,
    addExperience,
    addModelUrl,
    addObject,
    removeObject,
    resetRoom,
    roomId: loadedRoomId,
    localEdit: program.local ? state : null,
    isTransforming,
    saveLocation,
    selectedObject,
    selectedObjectId,
    setEnvironment,
    setSelectedObjectId,
    applyPreset,
    canUndo,
    canRedo,
    state,
    replaceState,
    undo,
    redo,
    undoLimit,
    updateObject,
    beginObjectTransform,
    endObjectTransform: commitTransform,
    commitTransform,
  };
}
