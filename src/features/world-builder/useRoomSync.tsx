import { tr } from "../../i18n";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  REALTIME_EVENTS,
  type RealtimeSocket,
  type RoomErrorPayload,
  type RoomProgramSyncPayload,
  type PresenceSupersededPayload,
} from "../../realtime/protocol";
import { RoomSaveQueue } from "./roomSync";
import { savePendingRoomEdit, saveRoomProgramState } from "./storage";
import type { RoomProgramState } from "./types";
import type { useRoomProgram } from "./useRoomProgram";

type Options = {
  roomId?: string;
  socket: RealtimeSocket | null;
  program: ReturnType<typeof useRoomProgram>;
  canEdit: boolean;
  presenceActive: boolean;
};

export function useRoomSync({ roomId, socket, program, canEdit, presenceActive }: Options) {
  const { replaceState, isTransforming, localEdit } = program;
  const queue = useMemo(() => new RoomSaveQueue(roomId ?? ""), [roomId]);
  const timer = useRef<number | undefined>(undefined);
  const persisted = useRef<RoomProgramState | null>(null);
  const [view, setView] = useState(() => ({
    supportsLevels: false, draftProblem: queue.draftProblem,
    status: queue.status, canResolve: false, revision: queue.revision, volatile: false,
  }));

  const flush = useCallback(function flush() {
    window.clearTimeout(timer.current);
    const action = socket?.connected && queue.poll(performance.now());
    if (action && socket) {
      if (action === "refresh") {
        socket.emit(REALTIME_EVENTS.requestRoomProgram, { roomId: queue.roomId });
      } else {
        socket.emit(REALTIME_EVENTS.roomProgramUpdate, action);
      }
    }

    if (queue.pending !== persisted.current && savePendingRoomEdit(queue.roomId, queue.pending)) {
      persisted.current = queue.pending;
    }
    setView({
      supportsLevels: queue.supportsLevels, draftProblem: queue.draftProblem,
      status: queue.status, canResolve: queue.canResolve, revision: queue.revision,
      volatile: !!queue.pending && queue.pending !== persisted.current,
    });
    const wake = queue.wakeAt;
    if (socket?.connected && wake !== undefined) {
      timer.current = window.setTimeout(flush, Math.max(0, wake - performance.now()));
    }
  }, [queue, socket]);

  useLayoutEffect(() => {
    persisted.current = null;
  }, [queue]);

  useLayoutEffect(() => {
    if (!socket || !roomId) return;
    const receive = (payload: RoomProgramSyncPayload) => {
      const incoming = queue.receive(payload, socket.id);
      if (incoming) replaceState(incoming);
      // An acknowledgement updates the durable cache without resetting undo.
      else if (payload.roomId === roomId && payload.serverRevision === queue.revision &&
               payload.state.version === 3 && payload.sourceClientId === socket.id && !payload.rejected) {
        saveRoomProgramState(roomId, payload.state);
      }
      flush();
    };
    const reject = (error: RoomErrorPayload) => {
      queue.reject(error);
      flush();
    };
    const disconnect = () => {
      queue.disconnect();
      flush();
    };
    const superseded = (payload: PresenceSupersededPayload) => {
      if (payload.roomId === roomId) disconnect();
    };
    socket.on(REALTIME_EVENTS.roomProgramState, receive);
    socket.on(REALTIME_EVENTS.roomError, reject);
    socket.on(REALTIME_EVENTS.presenceSuperseded, superseded);
    socket.on("disconnect", disconnect);
    return () => {
      window.clearTimeout(timer.current);
      queue.disconnect();
      socket.off(REALTIME_EVENTS.roomProgramState, receive);
      socket.off(REALTIME_EVENTS.roomError, reject);
      socket.off(REALTIME_EVENTS.presenceSuperseded, superseded);
      socket.off("disconnect", disconnect);
    };
  }, [queue, roomId, socket, replaceState, flush]);

  useLayoutEffect(() => {
    queue.setAccess(presenceActive && !!socket?.connected, canEdit);
    queue.setDragging(isTransforming);
  }, [queue, socket, canEdit, presenceActive, isTransforming]);

  // Only a new local snapshot enters the queue. Permission changes, server
  // replacements and acks must never turn an old local snapshot into a write.
  useLayoutEffect(() => {
    if (roomId && program.roomId === roomId && localEdit) queue.edit(localEdit);
  }, [queue, roomId, program.roomId, localEdit]);

  useLayoutEffect(() => {
    const deferred = queue.takeDeferredSnapshot();
    if (deferred) replaceState(deferred);
    flush();
  }, [queue, replaceState, flush, localEdit, canEdit, presenceActive, isTransforming]);

  return {
    ...view,
    canRetry: !view.draftProblem && view.canResolve && canEdit && presenceActive,
    canRefresh: !view.canResolve && view.status === "timeout" && presenceActive,
    refresh() {
      if (roomId && socket?.connected && presenceActive) {
        socket.emit(REALTIME_EVENTS.requestRoomProgram, { roomId });
      }
    },
    retry() {
      queue.retry();
      flush();
    },
    useServerVersion() {
      const incoming = queue.useServer();
      if (incoming) replaceState(incoming);
      flush();
    },
  };
}

export function RoomSyncNotice({ sync }: { sync: ReturnType<typeof useRoomSync> }) {
  if (sync.status === "saved" || sync.status === "waiting" || sync.status === "saving") return null;
  const message = sync.draftProblem ?? (sync.status === "stale_revision"
    ? tr("This space changed on the server. Your edits are still here.")
    : sync.status === "timeout"
      ? tr("Save not confirmed. Check the server version before retrying.")
      : sync.status === "disconnected" || sync.status === "draft"
        ? tr("Local draft. Reconnect with editing access to save.")
        : tr("Your changes could not be saved. Your local edits are still here."));
  return (
    <div role="alert" className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[9700] w-[min(92vw,24rem)] -translate-x-1/2 rounded-xl border border-amber-400/40 bg-black/95 p-3 text-sm text-amber-100">
      {message}
      {sync.volatile && <p>{tr("Storage unavailable. Leaving this page may lose your edits.")}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {sync.canRefresh && <button className="rounded bg-white/15 p-2" onClick={sync.refresh}>{tr("Check server")}</button>}
        {sync.canResolve && <button className="rounded bg-white/15 p-2" onClick={sync.useServerVersion}>{tr("Discard my edits")}</button>}
        {sync.canRetry && <button className="rounded bg-white/15 p-2" onClick={sync.retry}>{tr("Replace server version")}</button>}
      </div>
    </div>
  );
}
