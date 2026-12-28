import { tr } from "../../i18n";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HubSignIn } from "./HubSignIn";
import { ekza, useEkza } from "./store";
export function EkzaPanel() {
  const state = useEkza();
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!state.account) setLibrary(false);
  }, [state.account]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus();
  }, [open]);
  const items = library ? state.library : state.catalogue;
  const button =
    "rounded-lg border border-white/20 px-3 py-2 text-sm disabled:opacity-40";
  return (
    <>
      <button
        type="button"
        className="rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-sm text-white"
        onClick={() => setOpen(true)}
      >
        {state.account
          ? `Ekza · ${state.account.account.displayName || state.account.account.username}`
          : tr("Ekza account")}
      </button>
      {open &&
        createPortal(
          <div
            ref={dialog}
            tabIndex={-1}
            className="fixed inset-0 z-[9600] flex items-center justify-center bg-black/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={tr("Ekza account")}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setOpen(false);
              }
              if (e.key === "Tab") {
                const controls = Array.from(
                  dialog.current?.querySelectorAll<HTMLElement>(
                    "button:not(:disabled), a[href]",
                  ) ?? [],
                );
                const first = controls[0],
                  last = controls[controls.length - 1];
                if (
                  e.shiftKey &&
                  (document.activeElement === first ||
                    document.activeElement === dialog.current)
                ) {
                  e.preventDefault();
                  last?.focus();
                } else if (
                  !e.shiftKey &&
                  (document.activeElement === last ||
                    document.activeElement === dialog.current)
                ) {
                  e.preventDefault();
                  first?.focus();
                }
              }
            }}
          >
            <section className="max-h-[90dvh] w-full max-w-2xl overflow-auto rounded-2xl border border-white/20 bg-neutral-950 p-5 text-white">
              <div className="flex items-center justify-between">
                <h2 className="text-xl">{tr("Ekza account")}</h2>
                <button className={button} onClick={() => setOpen(false)}>
                  {tr("Close")}
                </button>
              </div>
              <p className="my-3 text-sm text-white/70">
                {tr("Sign in through Ekza to wear approved models and access your saved library.")}
              </p>
              <div className="flex flex-wrap gap-2">
                {state.account ? (
                  <>
                    <span className="py-2">
                      {state.account.account.displayName || state.account.account.username}
                    </span>
                    <button
                      className={button}
                      onClick={() => void ekza.logout()}
                    >
                      {tr("Sign out")}
                    </button>
                  </>
                ) : <HubSignIn />}
                <button
                  className={button}
                  disabled={state.busy || !state.connected}
                  onClick={() => void ekza.refresh()}
                >
                  {tr("Refresh")}
                </button>
              </div>
              {state.account && state.error && (
                <p role="alert" className="my-3 text-amber-200">
                  {state.error}
                </p>
              )}
              {state.busy && (
                <p role="status" className="my-3">
                  {tr("Checking your account or avatar…")}
                </p>
              )}
              {state.renderStatus === "rendering" && (
                <p role="status">{tr("Preparing your character…")}</p>
              )}
              <div className="my-4 flex gap-2">
                <button
                  aria-pressed={!library}
                  className={button}
                  onClick={() => setLibrary(false)}
                >
                  {tr("Catalogue")}
                </button>
                <button
                  aria-pressed={library}
                  className={button}
                  disabled={!state.account}
                  onClick={() => setLibrary(true)}
                >
                  {tr("My avatars")}
                </button>
              </div>
              {!items.length && !state.busy && (
                <p className="text-sm text-white/60">
                  {library
                    ? tr("Save an avatar in Studio to add it to your library. Only versions approved for Space appear here.")
                    : tr("No approved avatars are available yet. You can use a default avatar.")}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {items.map((avatar) => (
                  <article
                    key={`${avatar.id}:${avatar.revisionId}`}
                    className="rounded-xl border border-white/10 p-3"
                  >
                    {avatar.thumbnailUrl && (
                      <img
                        className="aspect-square w-full rounded object-contain"
                        src={avatar.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <h3 className="mt-2">{avatar.name}</h3>
                    <p className="text-xs text-white/50">
                      {avatar.license.text}
                      {avatar.license.attribution &&
                        ` · ${avatar.license.attribution}`}
                    </p>
                    <button
                      className={`${button} mt-2 w-full`}
                      disabled={!state.account || state.busy || !state.connected}
                      onClick={() => void ekza.equip(avatar)}
                    >
                      {state.selected?.avatar.id === avatar.id &&
                      state.renderStatus === "ready"
                        ? tr("Wearing")
                        : state.account ? tr("Wear") : tr("Sign in to wear")}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
