import type { RoomProgramState } from "./types";

const STORAGE_PREFIX = "ekza.roomProgram.v1";

export const createDefaultRoomProgramState = (): RoomProgramState => ({
  version: 1,
  environmentId: "cosmic-grass",
  objects: [],
  updatedAt: Date.now(),
});

const getStorageKey = (roomId: string) => `${STORAGE_PREFIX}.${roomId}`;

export function loadRoomProgramState(roomId: string): RoomProgramState {
  if (typeof window === "undefined") return createDefaultRoomProgramState();

  try {
    const raw = window.localStorage.getItem(getStorageKey(roomId));
    if (!raw) return createDefaultRoomProgramState();
    const parsed = JSON.parse(raw) as Partial<RoomProgramState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.objects)) {
      return createDefaultRoomProgramState();
    }

    return {
      ...createDefaultRoomProgramState(),
      ...parsed,
      objects: parsed.objects,
    };
  } catch {
    return createDefaultRoomProgramState();
  }
}

export function saveRoomProgramState(roomId: string, state: RoomProgramState) {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(
    getStorageKey(roomId),
    JSON.stringify({ ...state, updatedAt: Date.now() })
  );
}
