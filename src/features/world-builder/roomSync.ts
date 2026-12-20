import type {
  RoomErrorCode,
  RoomErrorPayload,
  RoomProgramSyncPayload,
  RoomProgramUpdatePayload,
} from "../../realtime/protocol";
import type { RoomProgramState } from "./types";

// The server refills two writes per second. Leave room for timer jitter.
export const ROOM_WRITE_INTERVAL = 550;
export const ROOM_ACK_TIMEOUT = 8_000;

export type SyncIssue = RoomErrorCode | "disconnected" | "timeout" | "draft";

/**
 * One queue per room. The server acknowledges a write by broadcasting the
 * incremented revision with our socket ID, NOT by invoking a Socket.IO callback.
 * A newer draft always supersedes the queued snapshot, never the in-flight one.
 */
export class RoomSaveQueue {
  private server: RoomProgramSyncPayload | null = null;
  private flight: { state: RoomProgramState; deadline: number; revision: number } | null = null;
  private nextWriteAt = 0;
  private editable = false;
  private dragging = false;
  private issue: SyncIssue | null = null;
  private draft: RoomProgramState | null = null;

  constructor(readonly roomId: string) {}

  get pending() { return this.draft; }
  get revision() { return this.server?.serverRevision; }
  get status() {
    if (this.issue) return this.issue;
    if (this.dragging || this.draft) return "saving";
    return this.server ? "saved" : "waiting";
  }
  get canResolve() {
    return !!this.issue && !!this.server && !this.flight && !this.dragging;
  }

  setAccess(present: boolean, canEdit: boolean) {
    this.editable = present && canEdit;
    if (!this.editable && this.draft && !this.issue) this.issue = "disconnected";
  }

  disconnect() {
    this.setAccess(false, false);
    this.server = null;
    this.flight = null;
  }

  setDragging(active: boolean) {
    this.dragging = active;
  }

  // During pointer capture a newer server snapshot is held back until React
  // has committed the last local patch. An empty gesture has nothing to merge.
  takeDeferredSnapshot() {
    if (this.dragging || this.draft || this.issue !== "stale_revision") return;
    return this.useServer();
  }

  edit(state: RoomProgramState) {
    this.draft = state;
    // A restored draft or a dev-only change must never upload on sign-in.
    if (!this.server || !this.editable) this.issue ??= "draft";
  }

  /** Return a server snapshot only when it is safe to replace the local scene. */
  receive(payload: RoomProgramSyncPayload, socketId?: string) {
    if (payload.roomId !== this.roomId) return;
    const previous = this.revision;
    if (previous !== undefined && payload.serverRevision < previous) return;

    this.server = payload;
    const flight = this.flight;
    if (flight && !payload.rejected && socketId && payload.sourceClientId === socketId &&
        payload.serverRevision === flight.revision + 1) {
      this.flight = null;
      // The server stamps updatedAt itself. Compare immutable local snapshots,
      // not timestamps. Preserve any edits made while the ack was in flight.
      if (this.draft === flight.state) {
        this.draft = null;
        this.issue = null;
      }
      return;
    }

    if (this.draft || this.dragging) {
      if (payload.rejected || previous === undefined || payload.serverRevision > previous) {
        // A newer revision makes any write based on the old one obsolete.
        // Keep the newest local edit until the editor chooses a version.
        this.flight = null;
        this.issue = payload.rejected ?? "stale_revision";
      }
      return;
    }
    if (previous !== payload.serverRevision) return payload.state;
  }

  reject(error: RoomErrorPayload) {
    if (error.roomId !== this.roomId || error.claimId !== undefined || !this.flight) return;
    this.flight = null;
    this.issue = error.code;
  }

  retry() {
    if (this.canResolve && this.editable) this.issue = null;
  }

  useServer() {
    if (!this.canResolve) return;
    this.issue = null;
    this.draft = null;
    return this.server?.state;
  }

  /** Earliest time to send, or to check for an overdue acknowledgement. */
  get wakeAt() {
    if (this.flight) return this.flight.deadline;
    if (!this.server || !this.editable || !this.draft || this.issue || this.dragging) return;
    return this.nextWriteAt;
  }

  poll(now: number): RoomProgramUpdatePayload | "refresh" | undefined {
    const due = this.wakeAt;
    if (due === undefined || due > now) return;
    if (this.flight) {
      // A lost acknowledgement may hide a successful write. Read the server
      // version first and require explicit confirmation before overwriting it.
      this.issue = "timeout";
      this.flight = null;
      this.server = null;
      return "refresh";
    }
    if (!this.draft || !this.server) return;
    const revision = this.server.serverRevision;
    this.flight = { state: this.draft, revision, deadline: now + ROOM_ACK_TIMEOUT };
    this.nextWriteAt = now + ROOM_WRITE_INTERVAL;
    return { roomId: this.roomId, state: this.draft, writerVersion: 2, serverRevision: revision };
  }
}
