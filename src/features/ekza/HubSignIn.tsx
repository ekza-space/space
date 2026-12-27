import { tr } from "../../i18n";
import { ekza, useEkza } from "./store";

// Credentials stay in Hub. Space receives only the approved project session.
export function HubSignIn() {
  const { account, connected, busy, pairing, error } = useEkza();
  if (account) return null;
  const shared = pairing?.verificationUrl.startsWith("https://www.ekza.io/login?");
  if (pairing) return (
    <div className="grid gap-3" aria-live="polite">
      <p>{shared ? tr("Sign in to Ekza and confirm the matching Space code.") : tr("Sign in with your email in Ekza Hub. Confirm this code to connect Space.")}</p>
      <strong className="select-all rounded-xl border border-cyan-200/25 bg-cyan-200/10 px-3 py-3 text-center font-mono text-2xl tracking-widest text-cyan-100">
        {pairing.userCode}
      </strong>
      <a href={pairing.verificationUrl} target="_blank" rel="noopener noreferrer"
         className="flex min-h-[46px] items-center justify-center rounded-xl bg-[#82f8da] px-4 font-semibold text-slate-950">
        {shared ? tr("Open Ekza ↗") : tr("Open Ekza Hub ↗")}
      </a>
      <p className="text-xs text-slate-300">{tr("Return here after approval. Never confirm a different code.")}</p>
    </div>
  );
  return (
    <div className="grid gap-2">
      <button type="button" disabled={!connected || busy} onClick={() => void ekza.connect()}
        className="min-h-[46px] rounded-xl bg-[#82f8da] px-4 font-semibold text-slate-950 disabled:opacity-50">
        {!connected ? tr("Connecting to Space…") : busy ? tr("Checking account…") : tr("Sign in with email")}
      </button>
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    </div>
  );
}
