import type { MoveServerPayload, NewUserPayload } from "../../realtime/protocol";
import type { RemoteClient, RemoteClients, Vector3Tuple } from "../../world/types";

function coordinates(value: unknown): Vector3Tuple | undefined {
  if (!Array.isArray(value) || value.length < 3) return;
  const [x, y, z] = value;
  if ([x, y, z].every(Number.isFinite)) return [x, y, z];
}

/** React owns membership and appearance. Only the frame loop reads live motion. */
export function createRoster(snapshot: RemoteClients, self?: string) {
  let clients: RemoteClients = {};
  const sequence = new Map<string, number>();
  for (const [id, client] of Object.entries(snapshot)) {
    if (id === self) continue;
    const position = coordinates(client.position);
    clients[id] = {
      ...client, position,
      motion: position ? { position, rotation: client.rotation ?? 0 } : undefined,
    };
  }

  function update(id: string, data: Partial<RemoteClient>, position?: Vector3Tuple, sprint = false) {
    const old = Object.prototype.hasOwnProperty.call(clients, id) ? clients[id] : undefined;
    const piano=data.piano===undefined?old?.piano:data.piano;
    const study = data.study === undefined ? old?.study : data.study;
    const nickname = data.nickname ?? old?.nickname;
    const avatar = data.avatar ?? old?.avatar;
    // A full avatar record can clear a prior scale. A pose-only packet must
    // leave it alone, including on the first movement after a profile swap.
    const avatarHeightScale = data.avatar !== undefined
      ? data.avatarHeightScale
      : data.avatarHeightScale ?? old?.avatarHeightScale;
    const rotation = Number.isFinite(data.rotation) ? data.rotation! : old?.motion?.rotation ?? 0;
    let motion = old?.motion;
    if (position) {
      if (motion) {
        motion.position = position;
        motion.rotation = rotation;
      } else {
        motion = { position, rotation };
      }
      if (sprint) motion.sprint = true;
      else if (motion.sprint) delete motion.sprint;
    }
    if (old && old.piano===piano && old.study === study && old.motion === motion && old.avatar === avatar &&
        old.nickname === nickname && old.avatarHeightScale === avatarHeightScale) return;
    clients = {
      ...clients,
      [id]: { id, avatar, nickname, avatarHeightScale, motion, ...(study ? {study} : {}), ...(piano?{piano}:{}),
        position: motion?.position, rotation: motion?.rotation },
    };
    return clients;
  }

  return {
    initial: clients,
    join({ id, userData }: NewUserPayload) {
      if (!id || id === self) return;
      // Never roll back a newer sequenced pose on an appearance notification.
      const initial = sequence.has(id) ? undefined : coordinates(userData?.position);
      return update(id, userData ?? {}, initial);
    },
    remove(id: string) {
      if (!Object.prototype.hasOwnProperty.call(clients, id)) return;
      sequence.delete(id);
      clients = { ...clients };
      delete clients[id];
      return clients;
    },
    move(packet: MoveServerPayload) {
      const { id, serverSeq } = packet;
      if (!id || id === self) return;
      const position = coordinates(packet.position);
      if (!position) return;
      if (serverSeq !== undefined) {
        if (!Number.isSafeInteger(serverSeq) || serverSeq <= (sequence.get(id) ?? 0)) return;
        sequence.set(id, serverSeq);
      }
      return update(id, packet, position, packet.sprint === true);
    },
  };
}
