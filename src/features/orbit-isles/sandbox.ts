import { tr } from "../../i18n";
import {
  REALTIME_EVENTS as events,
  type RealtimeSocket, type SandboxEdit, type SandboxPatch, type SandboxSnapshot,
} from "../../realtime/protocol";
import { LIMIT, protectedLanding, terrain, VOLUME } from "./model";
import type { WorldSession } from "./session";

export type SandboxSync = {
  phase: "loading" | "ready" | "saving" | "unavailable";
  revision?: number;
  submit?: (edit: SandboxEdit) => boolean;
  retry?: () => void;
};

function validCell(id: number, value: number) {
  return Number.isInteger(id) && id >= 0 && id < VOLUME && !protectedLanding(id)
    && Number.isInteger(value) && value >= 0 && value <= 7;
}

function decodeSnapshot(snapshot: SandboxSnapshot, base: Uint8Array) {
  if (snapshot.version !== 1 || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0
    || !snapshot.cells || typeof snapshot.cells !== "object" || Array.isArray(snapshot.cells)) return;
  const changes = new Map<number, number>();
  for (const [key, value] of Object.entries(snapshot.cells)) {
    const id = Number(key);
    if (String(id) !== key || !validCell(id, value) || base[id] === value || changes.size >= LIMIT) return;
    changes.set(id, value);
  }
  if (snapshot.revision >= changes.size) return changes;
}

// One binding per confirmed room membership. A late acknowledgement from a
// previous connection can never touch a new map or an owner's personal draft.
export function bindSandbox(socket: RealtimeSocket, session: WorldSession) {
  const base = terrain(3);
  let changes = new Map<number, number>();
  let revision = -1;
  let active = true;
  let loading = false;
  let available = false;
  const pending = new Set<number>();

  function render(boardChanged = false) {
    session.updateSandbox({
      phase: pending.size ? "saving" : "ready", revision, submit,
    }, boardChanged ? changes : undefined);
  }
  function fail() {
    available = false;
    session.updateSandbox({ phase: "unavailable", retry: load });
  }
  function load() {
    if (!active || loading) return;
    if (!socket.connected) return fail();
    loading = true;
    available = false;
    session.updateSandbox({ phase: "loading" });
    // The server serializes this response with every block commit. Any
    // earlier deltas are already represented by the returned snapshot.
    socket.timeout(8000).emit(events.sandboxSync, (error, snapshot) => {
      if (!active) return;
      loading = false;
      if (error || !snapshot || "error" in snapshot) return fail();
      const next = decodeSnapshot(snapshot, base);
      if (!next) return fail();
      revision = snapshot.revision;
      changes = next;
      available = true;
      render(true);
    });
  }
  function receive(patch: SandboxPatch) {
    if (!active || !available) return;
    if (patch.revision <= revision) return render();
    const { id, value } = patch;
    if (patch.revision !== revision + 1 || !validCell(id, value)) return load();
    if (value === base[id]) changes.delete(id);
    else changes.set(id, value);
    revision = patch.revision;
    render(true);
  }
  function submit(edit: SandboxEdit) {
    if (!active || !available || !socket.connected || pending.has(edit.id)) return false;
    pending.add(edit.id);
    render();
    // Only a persisted patch changes terrain. Never replay unconfirmed
    // edits against a map which other visitors may have changed meanwhile.
    socket.timeout(8000).emit(events.sandboxEdit, edit, (error, reply) => {
      if (!active) return;
      pending.delete(edit.id);
      if (!available) return;
      if (error || !reply) {
        session.message(tr("Checking whether your edit was saved…"));
        return load();
      }
      if (!("error" in reply)) return receive(reply);
      if (reply.error === "storage" || reply.error === "wrong_room") return fail();
      if (reply.error === "rate_limited") {
        render();
        session.message(tr("Too fast · Try again in a moment"));
        return;
      }
      session.message(reply.error === "full" ? tr("World full · Restore a block first") : tr("That block changed · Try again"));
      load();
    });
    return true;
  }

  const resume = () => { if (document.visibilityState === "visible") load(); };
  socket.on(events.sandboxBlock, receive);
  document.addEventListener("visibilitychange", resume);
  load();
  return () => {
    active = false;
    socket.off(events.sandboxBlock, receive);
    document.removeEventListener("visibilitychange", resume);
    session.updateSandbox({ phase: "loading" });
  };
}
