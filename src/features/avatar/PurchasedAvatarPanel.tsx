import { tr } from "../../i18n";
import SolanaConnectButton from "../../components/SolanaConnectButton";
import type { usePurchasedAvatar } from "./usePurchasedAvatar";

export function PurchasedAvatarPanel({ passport }: { passport: ReturnType<typeof usePurchasedAvatar> }) {
  return (
    <section aria-label={tr("Purchased avatars")} className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
      <h2 className="mb-2 text-lg font-semibold">{tr("Your avatars, in Space")}</h2>
      <p className="mb-4 text-xs text-white/65">{tr("Use the wallet you bought with. This demo uses Solana Devnet.")}</p>
      {!passport.wallet ? <div className="space-y-3"><SolanaConnectButton /><button type="button" onClick={() => void passport.pair()} disabled={passport.busy} className="text-sm text-cyan-200 underline">{tr("Connect through Avatar Store")}</button></div> : !passport.authenticated ? <button type="button" disabled={passport.busy || !passport.canSign} onClick={() => void passport.authenticate()} className="rounded-lg bg-cyan-200 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{passport.busy ? tr("Confirm in your wallet…") : tr("Verify wallet & open library")}</button> : <>
        <div className="mb-3 flex items-center justify-between gap-3"><span className="text-xs text-white/60">{passport.wallet.slice(0, 5)}…{passport.wallet.slice(-5)}</span><button disabled={passport.busy} onClick={() => void passport.refresh()} className="text-xs text-cyan-200 underline disabled:opacity-50">{tr("Refresh")}</button></div>
        {!passport.items.length && !passport.busy && <p className="text-sm text-white/70">{tr("No purchases with approved Space support in this wallet yet.")}</p>}
        <ul className="space-y-2">{passport.items.map((avatar) => <li key={avatar.mint}><button type="button" disabled={passport.busy} onClick={() => void passport.equip(avatar)} aria-pressed={passport.selected?.avatar.mint === avatar.mint} className="flex w-full items-center gap-3 rounded-lg border border-white/20 p-2 text-left hover:bg-white/10 disabled:opacity-50">
          <img src={avatar.thumbnailUrl} alt="" className="h-12 w-12 rounded bg-white/10 object-contain" referrerPolicy="no-referrer" /><span><span className="block text-sm font-semibold">{avatar.name}</span><span className="text-xs text-cyan-200">{passport.selected?.avatar.mint === avatar.mint ? passport.renderStatus === "ready" ? tr("Equipped") : tr("Loading model…") : tr("Supported in Space")}</span></span>
        </button></li>)}</ul>
      </>}
      {passport.pairing && <div className="mt-4 rounded-lg border border-cyan-200/30 p-3"><p className="text-xs text-white/70">{tr("Confirm this code in the store:")}</p><p className="my-2 break-all font-mono text-lg">{passport.pairing.userCode}</p><a href={passport.pairing.verificationUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-cyan-200 underline">{tr("Open Avatar Store")}</a><p role="status" className="mt-2 text-xs text-white/60">{tr("Waiting for your wallet confirmation…")}</p></div>}
      {passport.busy && <p role="status" className="mt-3 text-xs text-cyan-200">{passport.progress || tr("Checking your purchases…")}</p>}
      {passport.error && <p role="alert" className="mt-3 text-sm text-rose-200">{passport.error}</p>}
      {passport.selected && <button type="button" onClick={passport.clear} className="mt-4 text-xs text-white/75 underline">{tr("Return to previous avatar")}</button>}
      <a href={`${passport.origin}/passport`} target="_blank" rel="noopener noreferrer" className="mt-4 block text-sm text-cyan-200 underline">{tr("Browse avatars & supported projects ↗")}</a>
    </section>
  );
}
