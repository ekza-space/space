import { tr } from "../../i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LIMIT, lookupProp } from "../props/catalog";
import PropStore from "../props/Store";
import type { PlanetSession } from "./session";
import "./furnish.css";

export default function Furnish({ session, time }: { session: PlanetSession; time: string }) {
  const { room, busy, notice, draft, connected } = useSyncExternalStore(session.subscribe, session.snapshot);
  const [discard, setDiscard] = useState(false);
  const dirty = !!draft?.history.length;
  const stale = !room?.mine || draft?.revision !== room.revision;
  function close() {
    if (busy) return;
    if (dirty) setDiscard(!discard);
    else session.closeWall();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (discard || busy || e.repeat) return;
      if (e.key.toLowerCase() === "r") session.change("rotate");
      if (e.key === "Delete" || e.key === "Backspace") session.change("remove");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        session.change("undo");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!draft) return null;
  const object = draft.objects[draft.selected];
  const full = draft.objects.length >= LIMIT;
  const message = stale
    ? tr("This room changed. Close and reopen Furnish to reload.")
    : !connected
      ? tr("Reconnecting…")
      : notice;
  return (
    <section className="pf-editor" role="dialog" aria-label={tr("Furnish studio")} aria-modal="true">
      <header className="pf-bar">
        <button onClick={close} disabled={busy} aria-label={tr("Close furniture editor")}>
          ×
        </button>
        <div>
          <b>{tr("Furnish")}</b>
          <small>
            {draft.objects.length} / {LIMIT} · {time}
          </small>
        </div>
        <button disabled={!dirty || busy} onClick={() => session.change("undo")}>
          {tr("Undo")}
        </button>
        <button
          className="pr-primary"
          disabled={!dirty || busy || stale || !connected}
          onClick={session.saveLayout}
        >
          {busy ? tr("Saving…") : tr("Save room")}
        </button>
      </header>
      <div className="pf-viewport" aria-hidden="true" />
      <div className="pf-actions">
        <div>
          <b>{object ? lookupProp(object.prop)?.title : tr("Choose a prop")}</b>
          <small>
            {object
              ? tr("Drag or tap the floor")
              : draft.objects.length
                ? tr("Select a piece to move it")
                : tr("Place it on the grid")}
          </small>
        </div>
        <button disabled={!object || busy} onClick={() => session.change("rotate")}>
          {tr("Rotate")}
        </button>
        <button disabled={!object || busy} onClick={() => session.change("remove")}>
          {tr("Remove")}
        </button>
      </div>
      <PropStore onPlace={session.place} disabled={busy || full || stale} />
      {(message || full) && (
        <div role="status" className="pr-note">
          {message || tr("Room full. Remove a piece to add another.")}
        </div>
      )}
      {discard && (
        <div className="pr-dialog">
          <div>
            <h2>{tr("Discard this layout?")}</h2>
            <p>{tr("Your last saved furniture and painting will stay in the room.")}</p>
            <button onClick={() => setDiscard(false)}>{tr("Keep editing")}</button>
            <button onClick={session.closeWall}>{tr("Discard")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
