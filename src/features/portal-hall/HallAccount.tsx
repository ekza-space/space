import { useLayoutEffect, useRef, useState } from "react";
import { tr } from "../../i18n";
import { HubSignIn } from "../ekza/HubSignIn";
import { ekza, useEkza } from "../ekza/store";

function SignInDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="hall-login" aria-labelledby="hall-login-title" onCancel={close}
      onKeyDown={event => event.stopPropagation()}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <section>
        <header>
          <h2 id="hall-login-title">{tr("Вход в Ekza")}</h2>
          <button type="button" onClick={close} aria-label={tr("Close")}>×</button>
        </header>
        <HubSignIn />
      </section>
    </dialog>
  );
}

export function HallAccount({ openProfile }: { openProfile?: () => void }) {
  const { account, pairing, connected, busy } = useEkza();
  const [open, setOpen] = useState(false);
  const username = account?.account.displayName || account?.account.username;
  const label = account ? tr("Мой профиль") : tr("Sign in");
  useLayoutEffect(() => {
    if (account) setOpen(false);
  }, [account]);

  function activate() {
    if (account) return openProfile?.();
    setOpen(true);
    // Reopen the current code if the user closed the dialog while approving.
    if (connected && !busy && !pairing) void ekza.connect();
  }

  return <>
    <button className="hall-pill hall-account" type="button" onClick={activate}
      aria-haspopup="dialog" aria-label={label} disabled={!!account && !openProfile}
      title={username ? label + " · " + username : label}>
      {account ? <>
        <span aria-hidden="true">{Array.from(username || "E")[0]}</span>
        <bdi>{username || label}</bdi>
      </> : <>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h12m-5-5 5 5-5 5"/>
        </svg>
        {label}
      </>}
    </button>
    {open && !account && <SignInDialog close={() => setOpen(false)} />}
  </>;
}
