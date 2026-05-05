import { useCallback, useEffect, useMemo, useState } from "react";
import { getAssetDefinition } from "./catalog";
import {
  createDefaultRoomProgramState,
  loadRoomProgramState,
  saveRoomProgramState,
} from "./storage";
import type {
  RoomAssetInstance,
  RoomAssetKind,
  RoomEnvironmentId,
  RoomProgramState,
} from "./types";
import type { Vector3Tuple } from "../../world/types";

const createObjectId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `asset-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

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

export function useRoomProgram(roomId?: string) {
  const storageRoomId = roomId || "default";
  const [state, setState] = useState<RoomProgramState>(() =>
    loadRoomProgramState(storageRoomId)
  );
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

  useEffect(() => {
    setState(loadRoomProgramState(storageRoomId));
    setSelectedObjectId(null);
  }, [storageRoomId]);

  useEffect(() => {
    saveRoomProgramState(storageRoomId, state);
  }, [state, storageRoomId]);

  const selectedObject = useMemo(
    () => state.objects.find((object) => object.id === selectedObjectId) ?? null,
    [selectedObjectId, state.objects]
  );

  const setEnvironment = useCallback((environmentId: RoomEnvironmentId) => {
    setState((prev) => touchRoomState({ ...prev, environmentId }));
  }, []);

  const addObject = useCallback((kind: RoomAssetKind) => {
    const definition = getAssetDefinition(kind);
    if (!definition) return;

    setState((prev) => {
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
    });
  }, []);

  const updateObject = useCallback(
    (id: string, patch: Partial<RoomAssetInstance>) => {
      setState((prev) => ({
        ...touchRoomState(prev),
        objects: prev.objects.map((object) =>
          object.id === id ? { ...object, ...patch } : object
        ),
      }));
    },
    []
  );

  const removeObject = useCallback((id: string) => {
    setState((prev) =>
      touchRoomState({
        ...prev,
        objects: prev.objects.filter((object) => object.id !== id),
      })
    );
    setSelectedObjectId((current) => (current === id ? null : current));
  }, []);

  const resetRoom = useCallback(() => {
    setState(touchRoomState(createDefaultRoomProgramState()));
    setSelectedObjectId(null);
  }, []);

  const saveLocation = useCallback(() => {
    setState((prev) => touchRoomState(prev));
  }, []);

  const replaceState = useCallback((nextState: RoomProgramState) => {
    const normalized = normalizeRoomState(nextState);
    setState(normalized);
    setSelectedObjectId((current) =>
      current && normalized.objects.some((object) => object.id === current)
        ? current
        : null
    );
  }, []);

  return {
    addObject,
    removeObject,
    resetRoom,
    roomId: storageRoomId,
    saveLocation,
    selectedObject,
    selectedObjectId,
    setEnvironment,
    setSelectedObjectId,
    state,
    replaceState,
    updateObject,
  };
}
