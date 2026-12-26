import { tr } from "../i18n";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { NETWORK_LABEL, useNetwork, type EkzaNetwork } from "../config/network";

const OPTIONS: EkzaNetwork[] = [
  WalletAdapterNetwork.Devnet,
  WalletAdapterNetwork.Mainnet,
];

/**
 * Mainnet remains visible as the next destination, but attempts are clamped
 * back to devnet and explained by the global network notice.
 */
export default function NetworkSwitcher({ className = "" }: { className?: string }) {
  const { network, setNetwork, isMainnet } = useNetwork();

  const onChange = (next: EkzaNetwork) => {
    if (next === WalletAdapterNetwork.Mainnet) {
      setNetwork(next);
      return;
    }
    if (next === network) return;
    setNetwork(next);
  };

  return (
    <div
      className={[
        "inline-flex items-center gap-1 rounded-full border p-0.5 text-xs font-semibold",
        isMainnet ? "border-emerald-400/40 bg-emerald-400/10" : "border-amber-300/40 bg-amber-300/10",
        className,
      ].join(" ")}
      title={tr("Solana cluster")}
    >
      {OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={option === network}
          title={
            option === WalletAdapterNetwork.Mainnet
              ? tr("Mainnet is coming later; Space currently runs on Devnet")
              : tr("Use Solana Devnet")
          }
          className={[
            "rounded-full px-2.5 py-1 transition-colors",
            option === network
              ? "bg-white/90 text-black"
              : "text-white/60 hover:text-white",
          ].join(" ")}
        >
          {NETWORK_LABEL[option]}
          {option === WalletAdapterNetwork.Mainnet && (
            <span className="ml-1 text-[9px] uppercase tracking-wide opacity-60">
              {tr("soon")}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
