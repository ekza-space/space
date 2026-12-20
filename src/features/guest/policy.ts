import type { RoomProgramSyncPayload } from "../../realtime/protocol";
import type { RemoteClients } from "../../world/types";
import { DEFAULT_AVATARS, FALLBACK_DEFAULT_AVATAR } from "../avatar/defaultAvatars";
import { buildRoomLevel } from "../world-builder/level";

/** An explicit guest build must never fall back to the full site on bad input. */
export function guestRooms(config: string): ReadonlyMap<string, number> {
  const rooms = new Map<string, number>();
  for (const item of config.split(",")) {
    const match = /^([1-9]\d{0,6})@(0|[1-9]\d*)$/.exec(item.trim());
    if (!match || rooms.has(match[1]) || !Number.isSafeInteger(Number(match[2]))) return new Map();
    rooms.set(match[1], Number(match[2]));
  }
  // Both native shells use room 1 for Home and cold-start recovery.
  return rooms.has("1") ? rooms : new Map();
}

export function guestDestination(path: string, rooms: ReadonlyMap<string, number>) {
  const id = /^\/(?:space|s)\/([1-9]\d{0,6})$/.exec(path)?.[1];
  return id && rooms.has(id) ? id : "1";
}

export function reviewedRoom(rooms: ReadonlyMap<string, number>, snapshot: RoomProgramSyncPayload) {
  const { roomId, serverRevision, state } = snapshot;
  if (!rooms.has(roomId) || rooms.get(roomId) !== serverRevision) return null;
  if (![1, 2, 3].includes(state.version) || state.objects.length > 200 ||
      !["studio-grid", "cosmic-grass", "empty-space"].includes(state.environmentId) ||
      !state.objects.every(o => ["cube", "sphere", "cone", "torus"].includes(o.kind))) return null;
  const level = buildRoomLevel(state);
  return level.problem ? null : { roomId, state, level };
}

export function guestRoster(clients: RemoteClients): RemoteClients {
  return Object.fromEntries(Object.entries(clients).map(([id, client]) => {
    const avatar = DEFAULT_AVATARS.find(item => item.url === client.avatar) ?? FALLBACK_DEFAULT_AVATAR;
    return [id, {
      id, nickname: "Guest", avatar: avatar.url, avatarHeightScale: avatar.heightScale,
      position: client.position, motion: client.motion,
    }];
  }));
}
