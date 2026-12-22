import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import SolanaConnectButton from "../../components/SolanaConnectButton";
import type { usePurchasedAvatar } from "./usePurchasedAvatar";

export function PurchasedAvatarPanel({ passport }: { passport: ReturnType<typeof usePurchasedAvatar> }) {
  const { search } = useLocation();
  const [open, setOpen] = useState(() => new URLSearchParams(search).has("passportAvatar"));
  useEffect(() => { if (new URLSearchParams(search).has("passportAvatar")) setOpen(true); }, [search]);
  return <div className="fixed right-[calc(env(safe-area-inset-right)+12px)] top-[calc(env(safe-area-inset-top)+5rem)] z-[8950] max-w-[calc(100vw-1.5rem)] text-white">
    <button type="button" onClick={() => setOpen(!open)} className="float-right min-h-[44px] rounded-lg border border-cyan-300/30 bg-black/85 px-4 py-2 text-sm" aria-expanded={open} aria-controls="purchased-avatar-panel" aria-label="Purchased avatars">
      <span className="sm:hidden">Avatars</span>
      <span className="hidden sm:inline">Purchased avatars</span>
    </button>
    {open && <section id="purchased-avatar-panel" aria-label="Purchased avatars" className="clear-both mt-12 max-h-[70dvh] w-80 overflow-auto rounded-xl border border-white/20 bg-[#0a111d]/95 p-4 shadow-xl backdrop-blur">
      <h2 className="mb-2 text-lg font-semibold">Your avatars, in Space</h2>
      <p className="mb-4 text-xs text-white/65">Use the wallet you bought with. This demo uses Solana Devnet.</p>
      {!passport.wallet ? <div className="space-y-3"><SolanaConnectButton /><button type="button" onClick={() => void passport.pair()} disabled={passport.busy} className="text-sm text-cyan-200 underline">Connect through Avatar Store</button></div> : !passport.authenticated ? <button type="button" disabled={passport.busy || !passport.canSign} onClick={() => void passport.authenticate()} className="rounded-lg bg-cyan-200 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{passport.busy ? "Confirm in your wallet…" : "Verify wallet & open library"}</button> : <>
        <div className="mb-3 flex items-center justify-between gap-3"><span className="text-xs text-white/60">{passport.wallet.slice(0, 5)}…{passport.wallet.slice(-5)}</span><button disabled={passport.busy} onClick={() => void passport.refresh()} className="text-xs text-cyan-200 underline disabled:opacity-50">Refresh</button></div>
        {!passport.items.length && !passport.busy && <p className="text-sm text-white/70">No purchases with approved Space support in this wallet yet.</p>}
        <ul className="space-y-2">{passport.items.map((avatar) => <li key={avatar.mint}><button type="button" disabled={passport.busy} onClick={() => void passport.equip(avatar)} aria-pressed={passport.selected?.avatar.mint === avatar.mint} className="flex w-full items-center gap-3 rounded-lg border border-white/20 p-2 text-left hover:bg-white/10 disabled:opacity-50">
          <img src={avatar.thumbnailUrl} alt="" className="h-12 w-12 rounded bg-white/10 object-contain" referrerPolicy="no-referrer" /><span><span className="block text-sm font-semibold">{avatar.name}</span><span className="text-xs text-cyan-200">{passport.selected?.avatar.mint === avatar.mint ? passport.renderStatus === "ready" ? "Equipped" : "Loading model…" : "Supported in Space"}</span></span>
        </button></li>)}</ul>
      </>}
      {passport.pairing && <div className="mt-4 rounded-lg border border-cyan-200/30 p-3"><p className="text-xs text-white/70">Confirm this code in the store:</p><p className="my-2 break-all font-mono text-lg">{passport.pairing.userCode}</p><a href={passport.pairing.verificationUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-cyan-200 underline">Open Avatar Store</a><p role="status" className="mt-2 text-xs text-white/60">Waiting for your wallet confirmation…</p></div>}
      {passport.busy && <p role="status" className="mt-3 text-xs text-cyan-200">{passport.progress || "Checking your purchases…"}</p>}
      {passport.error && <p role="alert" className="mt-3 text-sm text-rose-200">{passport.error}</p>}
      {passport.selected && <button type="button" onClick={passport.clear} className="mt-4 text-xs text-white/75 underline">Return to previous avatar</button>}
      <a href={`${passport.origin}/passport`} target="_blank" rel="noopener noreferrer" className="mt-4 block text-sm text-cyan-200 underline">Browse avatars & supported projects ↗</a>
    </section>}
  </div>;
}
