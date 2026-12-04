import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAssetDefinition } from "./catalog";
import {
  createDefaultRoomProgramState,
  loadRoomBuilderSettings,
  loadRoomProgramState,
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

/**
 * Models are referenced by URL (`https://` or `ipfs://`), never embedded. The
 * server refuses inline `data:` payloads and they would blow the room budget.
 */
export const normalizeModelUrl = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  if (trimmed.startsWith("ipfs://")) return trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

const modelLabelFromUrl = (url: string) => {
  const last = url.split("/").filter(Boolean).pop() ?? "";
  return last.replace(/\.(glb|gltf)$/i, "").slice(0, 64) || "Model";
};

/** The room server's 64-byte limit must also hold for Cyrillic and CJK titles. */
const gameLabel = (title: string) => {
  let label = "";
  const encoder = new TextEncoder();
  for (const character of title) {
    if (encoder.encode(label + character).length > 64) break;
    label += character;
  }
  return label;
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

export function useRoomProgram(
  roomId?: string,
  options: UseRoomProgramOptions = {}
) {
  const storageRoomId = roomId || "default";
  const [state, setState] = useState<RoomProgramState>(() =>
    loadRoomProgramState(storageRoomId)
  );
  const [loadedRoomId, setLoadedRoomId] = useState(storageRoomId);
  const [history, setHistory] = useState<RoomProgramState[]>([]);
  const [redoStack, setRedoStack] = useState<RoomProgramState[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [isTransforming, setIsTransforming] = useState(false);
  const lastStateRef = useRef(state);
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

  useEffect(() => {
    setState(loadRoomProgramState(storageRoomId));
    setLoadedRoomId(storageRoomId);
    setSelectedObjectId(null);
    setHistory([]);
    setRedoStack([]);
    historyRef.current = [];
    redoStackRef.current = [];
  }, [storageRoomId]);

  useEffect(() => {
    if (loadedRoomId === storageRoomId) saveRoomProgramState(storageRoomId, state);
  }, [state, storageRoomId, loadedRoomId]);

  useEffect(() => {
    lastStateRef.current = state;
  }, [state]);

  const applyWithHistory = useCallback(
    (
      updater: (prev: RoomProgramState) => RoomProgramState,
      shouldPushHistory: boolean
    ) => {
      setState((prev) => {
        const updated = updater(prev);
        // Reset, preset, and undo may remove the last placement, but the server
        // keeps upgraded rooms on v2 to protect them from older whole-room writers.
        const next = prev.version === 2 && updated.version === 1
          ? { ...updated, version: 2 as const }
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
    [undoLimit]
  );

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
      if (!definition) return;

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
    (rawUrl: string) => {
      const modelUrl = normalizeModelUrl(rawUrl);
      if (!modelUrl) {
        throw new Error("Enter an https:// or ipfs:// link to a .glb/.gltf file.");
      }

      applyWithHistory((prev) => {
        const object: RoomAssetInstance = {
          id: createObjectId(),
          kind: "model",
          label: modelLabelFromUrl(modelUrl),
          position: nextPosition(prev.objects.length),
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          color: "#e2e8f0",
          modelDataUrl: modelUrl,
          modelFileName: modelLabelFromUrl(modelUrl),
        };
        setSelectedObjectId(object.id);
        return touchRoomState({ ...prev, objects: [...prev.objects, object] });
      }, true);
    },
    [applyWithHistory]
  );

  const addExperience = useCallback((releaseId: string, label: string, manifestUrl?: string) => {
    if (!/^[0-9a-f]{64}$/.test(releaseId)) return;
    const id = createObjectId();
    setSelectedObjectId(id);
    applyWithHistory((prev) => {
      const object: RoomAssetInstance = {
        id, kind: "experience", releaseId, manifestUrl, label: gameLabel(label),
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
        if (!source) return prev;

        const duplicated: RoomAssetInstance = {
          ...source,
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
      const shouldPushHistory = options.pushHistory !== false;
      applyWithHistory(
        (prev) => ({
          ...touchRoomState(prev),
          objects: prev.objects.map((object) =>
            object.id === id ? { ...object, ...patch } : object
          ),
        }),
        shouldPushHistory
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
    setState((prev) => touchRoomState(prev));
  }, []);

  const beginObjectTransform = useCallback(() => {
    if (isTransforming) return;

    setIsTransforming(true);
    const nextHistory = [
      cloneRoomState(lastStateRef.current),
      ...historyRef.current,
    ].slice(0, undoLimit);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    redoStackRef.current = [];
    setRedoStack([]);
  }, [isTransforming, undoLimit]);

  const endObjectTransform = useCallback(() => {
    setIsTransforming(false);
  }, []);

  const commitTransform = useCallback(() => {
    endObjectTransform();
  }, [endObjectTransform]);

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
    setState(touchRoomState({ ...previousState, version: lastStateRef.current.version }));
  }, [isTransforming, undoLimit]);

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
    setState(touchRoomState({ ...nextState, version: lastStateRef.current.version }));
  }, [isTransforming, undoLimit]);

  const replaceState = useCallback((nextState: RoomProgramState) => {
    const normalized = normalizeRoomState(nextState);
    if (JSON.stringify(normalized) === JSON.stringify(lastStateRef.current)) {
      return;
    }

    setState(normalized);
    setHistory([]);
    setRedoStack([]);
    historyRef.current = [];
    redoStackRef.current = [];
    setSelectedObjectId((current) =>
      current && normalized.objects.some((object) => object.id === current)
        ? current
        : null
    );
  }, []);

  return {
    duplicateObject,
    addExperience,
    addModelUrl,
    addObject,
    removeObject,
    resetRoom,
    roomId: storageRoomId,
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
    endObjectTransform,
    commitTransform,
  };
}
