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

const touchRoomState = (state: RoomProgramState): RoomProgramState => ({
  ...state,
  updatedAt: Date.now(),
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

export function useRoomProgram(roomId?: string, options: UseRoomProgramOptions = {}) {
  const storageRoomId = roomId || "default";
  const [state, setState] = useState<RoomProgramState>(() =>
    loadRoomProgramState(storageRoomId)
  );
  const [history, setHistory] = useState<RoomProgramState[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [isTransforming, setIsTransforming] = useState(false);
  const lastStateRef = useRef(state);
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
    setHistory((current) => current.slice(0, undoLimit));
  }, [undoLimit]);

  useEffect(() => {
    setState(loadRoomProgramState(storageRoomId));
    setSelectedObjectId(null);
    setHistory([]);
  }, [storageRoomId]);

  useEffect(() => {
    saveRoomProgramState(storageRoomId, state);
  }, [state, storageRoomId]);

  useEffect(() => {
    lastStateRef.current = state;
  }, [state]);

  const applyWithHistory = useCallback(
    (
      updater: (prev: RoomProgramState) => RoomProgramState,
      shouldPushHistory: boolean
    ) => {
      setState((prev) => {
        const next = updater(prev);
        if (shouldPushHistory && next !== prev) {
          setHistory((current) =>
            [cloneRoomState(prev), ...current].slice(0, undoLimit)
          );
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
        };
        setSelectedObjectId(object.id);
        return touchRoomState({ ...prev, objects: [...prev.objects, object] });
      }, true);
    },
    [applyWithHistory]
  );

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
    (id: string, patch: Partial<RoomAssetInstance>, options: RoomObjectUpdateOptions = {}) => {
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
    setHistory((current) =>
      [cloneRoomState(lastStateRef.current), ...current].slice(0, undoLimit)
    );
  }, [isTransforming, undoLimit]);

  const endObjectTransform = useCallback(() => {
    setIsTransforming(false);
  }, []);

  const commitTransform = useCallback(() => {
    endObjectTransform();
  }, [endObjectTransform]);

  const canUndo = history.length > 0;
  const undo = useCallback(() => {
    if (isTransforming) return;

    setHistory((current) => {
      if (current.length === 0) return current;
      const [previousState, ...rest] = current;

      setState(previousState);
      setSelectedObjectId((currentSelected) =>
        currentSelected &&
        previousState.objects.some((object) => object.id === currentSelected)
          ? currentSelected
          : null
      );

      return rest;
    });
  }, [isTransforming]);

  const replaceState = useCallback((nextState: RoomProgramState) => {
    const normalized = normalizeRoomState(nextState);
    setState(normalized);
    setHistory([]);
    setSelectedObjectId((current) =>
      current && normalized.objects.some((object) => object.id === current)
        ? current
        : null
    );
  }, []);

  return {
    duplicateObject,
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
    state,
    replaceState,
    undo,
    undoLimit,
    updateObject,
    beginObjectTransform,
    endObjectTransform,
    commitTransform,
  };
}
