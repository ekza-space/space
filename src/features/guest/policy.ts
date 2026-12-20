import type { RoomProgramSyncPayload } from "../../realtime/protocol";
import type { RemoteClients } from "../../world/types";
import { DEFAULT_AVATARS, FALLBACK_DEFAULT_AVATAR } from "../avatar/defaultAvatars";
import { buildRoomLevel } from "../world-builder/level";

export function reviewedRoom(rooms: ReadonlyMap<string, number>, snapshot: RoomProgramSyncPayload) {
  const { roomId, serverRevision, state } = snapshot;
  if (snapshot.maxWriterVersion !== 0) return null;
  if (!rooms.has(roomId) || rooms.get(roomId) !== serverRevision) return null;
  if (![1, 2, 3].includes(state.version) || state.objects.length > 200 ||
      !["studio-grid", "cosmic-grass", "empty-space"].includes(state.environmentId) ||
      !state.objects.every(o => ["cube", "sphere", "cone", "torus"].includes(o.kind))) return null;
  if ((serverRevision === 0 && state.objects.length) ||
      state.objects.some(o => !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(o.color))) return null;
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
