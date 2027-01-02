import {
  REALTIME_EVENTS as events,
  type MoveServerPayload, type NewUserPayload, type PresenceReadyPayload,
  type PresenceSupersededPayload, type RealtimeSocket, type RoomErrorPayload,
} from "../../realtime/protocol";
import type { RemoteClients } from "../../world/types";
import { createRoster } from "./roster";

export type RoomStatus = "connecting" | "joining" | "online" | "offline" | "failed" | "superseded";

type Options = {
  socket: RealtimeSocket;
  roomId: string;
  presenceToken: string;
  nextClaim: () => number;
  status: (status: RoomStatus, initial?: RemoteClients) => void;
  clients: (clients: RemoteClients) => void;
  error: (error: RoomErrorPayload | null) => void;
  timeoutMs?: number;
  compactMoves?: boolean;
};

/** Own one route's listeners. Claims stay monotonic across routes on this socket. */
export function bindRoomPresence({
  socket, roomId, presenceToken, nextClaim, status, clients, error, timeoutMs = 10_000, compactMoves = true,
}: Options) {
  let pending: number | undefined;
  let roster: ReturnType<typeof createRoster> | undefined;
  let snapshot: RemoteClients | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const reset = (next: RoomStatus) => {
    clearTimeout(timer);
    pending = undefined;
    snapshot = undefined;
    roster = undefined;
    clients({});
    status(next);
  };
  const leave = () => {
    if (socket.connected && (roster || pending !== undefined)) {
      socket.emit(events.leaveSpace, { roomId, claimId: nextClaim() });
    }
  };
  const offline = () => reset("offline");
  const join = () => {
    if (disposed || roster || pending !== undefined) return;
    error(null);
    if (!socket.connected) {
      reset("connecting");
      timer = setTimeout(offline, timeoutMs);
      return;
    }
    reset("joining");
    const claimId = nextClaim();
    pending = claimId;
    timer = setTimeout(() => {
      if (claimId !== pending) return;
      leave();
      reset("failed");
    }, timeoutMs);
    // A server predating compactMoves ignores this flag. Both packet shapes
    // are accepted, with appearance delivered separately on newer servers.
    socket.emit(events.joinSpace, { roomId, presenceToken, claimId, compactMoves: compactMoves || undefined });
  };
  const retry = () => {
    join();
    if (!disposed && !socket.connected) socket.connect();
  };
  // The untagged snapshot immediately precedes the matching ready event in
  // the server's serialized presence transition. Never reuse an older pair.
  const existing = (value: RemoteClients) => {
    if (pending !== undefined) snapshot = value;
  };
  const ready = (value: PresenceReadyPayload) => {
    const current = snapshot;
    snapshot = undefined;
    if (pending === undefined || value.roomId !== roomId || value.claimId !== pending || !current) return;
    clearTimeout(timer);
    pending = undefined;
    roster = createRoster(current, socket.id);
    clients(roster.initial);
    // Retain the serialized join order even when React batches this
    // snapshot with a later visitor arriving in the same frame.
    status("online", roster.initial);
  };
  const failed = (reason: RoomErrorPayload) => {
    if (reason.roomId !== roomId) return;
    if (reason.claimId !== undefined) {
      if (reason.claimId !== pending) return;
      reset("failed");
    } else if (roster && roomId.startsWith("1/visit/") && reason.code === "invalid_room") {
      // The owner revoked this live visit after our original claim.
      reset("failed");
    }
    error(reason);
  };
  const superseded = (value: PresenceSupersededPayload) => {
    if (value.roomId !== roomId || !roster) return;
    reset("superseded");
    if (document.visibilityState === "visible" && document.hasFocus()) {
      timer = setTimeout(join, 0);
    }
  };
  const resume = () => {
    if (document.visibilityState === "visible" && !roster && pending === undefined) retry();
  };
  const changed = (result?: RemoteClients) => { if (result) clients(result); };
  const add = (value: NewUserPayload) => changed(roster?.join(value));
  const remove = (id: string) => changed(roster?.remove(id));
  const move = (value: MoveServerPayload) => changed(roster?.move(value));

  socket.on("connect", join);
  socket.on("connect_error", offline);
  socket.on("disconnect", offline);
  socket.on(events.roomError, failed);
  socket.on(events.existingClients, existing);
  socket.on(events.presenceReady, ready);
  socket.on(events.presenceSuperseded, superseded);
  socket.on(events.newUser, add);
  socket.on(events.deleteClient, remove);
  socket.on(events.move, move);
  window.addEventListener("focus", resume);
  window.addEventListener("online", resume);
  document.addEventListener("visibilitychange", resume);
  join();
  return {
    retry,
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(timer);
      socket.off("connect", join);
      socket.off("connect_error", offline);
      socket.off("disconnect", offline);
      socket.off(events.roomError, failed);
      socket.off(events.existingClients, existing);
      socket.off(events.presenceReady, ready);
      socket.off(events.presenceSuperseded, superseded);
      socket.off(events.newUser, add);
      socket.off(events.deleteClient, remove);
      socket.off(events.move, move);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
      leave();
    },
  };
}
