import { tr } from "../../i18n";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LIMIT, lookupProp } from "../props/catalog";
import PropStore from "../props/Store";
import type { PlanetSession } from "./session";
import "./furnish.css";

type Design = { id: string; characterName: string; props: string[]; createdAt: number };

function Designs({ session, close }: { session: PlanetSession; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rooms, setRooms] = useState<Design[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    fetch("/api/characters/state", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.rooms) || !data.rooms.every((room: Design) =>
        typeof room?.id === "string" && typeof room.characterName === "string" &&
        Number.isFinite(room.createdAt) && Array.isArray(room.props) &&
        room.props.every((id: unknown) => typeof id === "string"),
      )) throw new Error();
      setRooms(data.rooms);
    }).catch(() => {
      if (!controller.signal.aborted) setError(tr("Could not load designs. Close and try again."));
    });
    return () => controller.abort();
  }, []);
  return (
    <dialog ref={dialog} className="pf-designs" onCancel={close} aria-label={tr("Saved designs")}>
      <header>
        <b>{tr("Saved designs")}</b>
        <button onClick={close} aria-label={tr("Close")}>×</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!error && !rooms && <p role="status">{tr("Loading…")}</p>}
      {rooms && (rooms.length ? <>
        <p>{tr("Add the pieces together. Use Undo to remove them or Save room to keep them.")}</p>
        {rooms.map(room => (
          <button key={room.id} onClick={() => {
            const problem = session.addDesign(room.props);
            if (problem) setError(problem);
            else close();
          }}>
            <b>{room.characterName} · {new Date(room.createdAt).toLocaleDateString()}</b>
            <small>{room.props.map(id => tr(lookupProp(id)?.title ?? "?")).join(" · ")}</small>
          </button>
        ))}
      </> : <>
        <p>{tr("Save a design in Character Studio to add its furniture here.")}</p>
        <a href="/characters.html" target="_blank" rel="noopener noreferrer">{tr("Open Character Studio")} ↗</a>
      </>)}
    </dialog>
  );
}

export default function Furnish({ session, time }: { session: PlanetSession; time: string }) {
  const { room, busy, notice, draft, connected } = useSyncExternalStore(session.subscribe, session.snapshot);
  const [designs, setDesigns] = useState(false);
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
      if (designs) return;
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
            {draft.objects.length} / {LIMIT}{time && " · " + time}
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
        {import.meta.env.MODE === "characters" && (
          <button className="pf-open-designs" disabled={busy || full || stale || !connected} onClick={() => setDesigns(true)}>
            {tr("Designs")}
          </button>
        )}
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
      {import.meta.env.MODE === "characters" && designs && <Designs session={session} close={() => setDesigns(false)} />}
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
