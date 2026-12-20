import type { RoomProgramState } from "./types";
import type { RoomLocationPreset } from "./locationPresets";
import { ROOM_LOCATION_PRESETS } from "./locationPresets";

const STORAGE_PREFIX = "ekza.roomProgram.v1";
const PRESET_STORAGE_KEY = `${STORAGE_PREFIX}.presets`;
const SETTINGS_STORAGE_KEY = `${STORAGE_PREFIX}.settings`;

export type RoomBuilderSettings = {
  undoSteps: number;
};

const DEFAULT_ROOM_BUILDER_SETTINGS: RoomBuilderSettings = {
  undoSteps: 20,
};

export const createDefaultRoomProgramState = (): RoomProgramState => ({
  version: 1,
  environmentId: "cosmic-grass",
  objects: [],
  updatedAt: Date.now(),
});

const getStorageKey = (roomId: string) => `${STORAGE_PREFIX}.${roomId}`;
const getLevelStorageKey = (roomId: string) => `ekza.roomProgram.v3.${roomId}`;
const getExperienceStorageKey = (roomId: string) => `ekza.roomProgram.v2.${roomId}`;

export function loadRoomProgramState(roomId: string): RoomProgramState {
  if (typeof window === "undefined") return createDefaultRoomProgramState();

  try {
    // Old clients replace unknown schemas with an empty draft in their v1 key.
    const raw = window.localStorage.getItem(getLevelStorageKey(roomId)) ??
      window.localStorage.getItem(getExperienceStorageKey(roomId)) ??
      window.localStorage.getItem(getStorageKey(roomId));
    if (!raw) return createDefaultRoomProgramState();
    const parsed = JSON.parse(raw) as Partial<RoomProgramState>;
    if ((parsed.version !== 1 && parsed.version !== 2 && parsed.version !== 3) || !Array.isArray(parsed.objects)) {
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

  try {
    window.localStorage.setItem(
      state.version === 3 ? getLevelStorageKey(roomId) :
      state.version === 2 ? getExperienceStorageKey(roomId) : getStorageKey(roomId),
      JSON.stringify(state)
    );
  } catch {
    // Large locally imported models can exceed the browser storage quota.
  }
}

export function saveRoomLocationPresets(presets: RoomLocationPreset[]) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      PRESET_STORAGE_KEY,
      JSON.stringify(presets)
    );
  } catch {
    // Settings are optional when the WebView blocks storage or hits quota.
  }
}

export function loadRoomLocationPresets(): RoomLocationPreset[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return ROOM_LOCATION_PRESETS;
    const parsed = JSON.parse(raw) as RoomLocationPreset[];
    if (!Array.isArray(parsed) || parsed.length === 0) return ROOM_LOCATION_PRESETS;
    return parsed;
  } catch {
    return ROOM_LOCATION_PRESETS;
  }
}

const clampUndoSteps = (value: number) =>
  Math.max(1, Math.min(200, Math.floor(value || 0)));

export function loadRoomBuilderSettings(): RoomBuilderSettings {
  if (typeof window === "undefined") return DEFAULT_ROOM_BUILDER_SETTINGS;

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_ROOM_BUILDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RoomBuilderSettings>;
    if (!parsed || typeof parsed.undoSteps !== "number") {
      return DEFAULT_ROOM_BUILDER_SETTINGS;
    }

    return {
      ...DEFAULT_ROOM_BUILDER_SETTINGS,
      undoSteps: clampUndoSteps(parsed.undoSteps),
    };
  } catch {
    return DEFAULT_ROOM_BUILDER_SETTINGS;
  }
}

export function saveRoomBuilderSettings(settings: RoomBuilderSettings) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_ROOM_BUILDER_SETTINGS,
        undoSteps: clampUndoSteps(settings.undoSteps),
      })
    );
  } catch {
    // Settings are optional when the WebView blocks storage or hits quota.
  }
}

// Keep unacknowledged edits across room switches and WebView reloads. Using
// sessionStorage prevents one tab's acknowledgement from erasing another's work.
const pendingKey = (roomId: string) => `ekza.roomProgram.pending.${roomId}`;

export function loadPendingRoomEdit(roomId: string): RoomProgramState | null {
  try {
    const raw = window.sessionStorage.getItem(pendingKey(roomId));
    if (!raw) return null;
    const state = JSON.parse(raw) as RoomProgramState;
    return (state.version === 1 || state.version === 2 || state.version === 3) && Array.isArray(state.objects)
      ? state : null;
  } catch {
    return null;
  }
}

export function savePendingRoomEdit(roomId: string, state: RoomProgramState | null) {
  try {
    if (state) window.sessionStorage.setItem(pendingKey(roomId), JSON.stringify(state));
    else window.sessionStorage.removeItem(pendingKey(roomId));
    return true;
  } catch {
    return false;
  }
}
