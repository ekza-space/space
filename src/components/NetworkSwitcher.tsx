import { useWallet } from "@solana/wallet-adapter-react";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { NETWORK_LABEL, useNetwork, type EkzaNetwork } from "../config/network";

const OPTIONS: EkzaNetwork[] = [
  WalletAdapterNetwork.Devnet,
  WalletAdapterNetwork.Mainnet,
];

/**
 * Cluster toggle. Switching disconnects the wallet (its accounts differ per
 * cluster) and reloads so every provider re-reads the new endpoint cleanly.
 */
export default function NetworkSwitcher({ className = "" }: { className?: string }) {
  const { network, setNetwork, isMainnet } = useNetwork();
  const { disconnect } = useWallet();

  const onChange = async (next: EkzaNetwork) => {
    if (next === network) return;
    try {
      await disconnect();
    } catch {
      // wallet may already be disconnected
    }
    setNetwork(next);
    // Full reload: ConnectionProvider endpoint and all cached chain reads reset.
    window.location.reload();
  };

  return (
    <div
      className={[
        "inline-flex items-center gap-1 rounded-full border p-0.5 text-xs font-semibold",
        isMainnet ? "border-emerald-400/40 bg-emerald-400/10" : "border-amber-300/40 bg-amber-300/10",
        className,
      ].join(" ")}
      title="Solana cluster"
    >
      {OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={[
            "rounded-full px-2.5 py-1 transition-colors",
            option === network
              ? "bg-white/90 text-black"
              : "text-white/60 hover:text-white",
          ].join(" ")}
        >
          {NETWORK_LABEL[option]}
        </button>
      ))}
    </div>
  );
}
