import { tr } from "../i18n";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clusterApiUrl } from "@solana/web3.js";
import {
  MAINNET_UNAVAILABLE_MESSAGE,
  resolveDevnetEndpoint,
  resolveSupportedNetwork,
  SUPPORTED_SOLANA_NETWORK,
  type SolanaNetworkName,
} from "./networkPolicy";

/**
 * Runtime Solana network policy. Space is currently deployed on devnet only;
 * stale mainnet/testnet preferences are normalized before providers mount.
 */

export type EkzaNetwork = SolanaNetworkName;

const STORAGE_KEY = "ekza.network";

const cleanEnv = (value: string | undefined) => value?.trim() ?? "";

const readInitialNetwork = () => {
  if (typeof window === "undefined") {
    return resolveSupportedNetwork(import.meta.env.VITE_SOLANA_NETWORK);
  }
  try {
    return resolveSupportedNetwork(
      window.localStorage.getItem(STORAGE_KEY),
      import.meta.env.VITE_SOLANA_NETWORK
    );
  } catch {
    return resolveSupportedNetwork(import.meta.env.VITE_SOLANA_NETWORK);
  }
};

const persistSupportedNetwork = () => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, SUPPORTED_SOLANA_NETWORK);
  } catch {
    // ignore private-mode storage failures
  }
};

/** Devnet endpoint with an explicitly cluster-scoped override. */
export function endpointFor(_network: EkzaNetwork): string {
  return resolveDevnetEndpoint({
    devnetOverride: cleanEnv(import.meta.env.VITE_SOLANA_RPC_URL_DEVNET),
    publicDevnetEndpoint: clusterApiUrl(SUPPORTED_SOLANA_NETWORK),
  });
}

export function explorerClusterSuffix(network: EkzaNetwork): string {
  return network === "mainnet-beta" ? "" : `?cluster=${network}`;
}

export const NETWORK_LABEL: Record<EkzaNetwork, string> = {
  "mainnet-beta": "Mainnet",
  devnet: "Devnet",
  testnet: "Testnet",
};

type NetworkContextValue = {
  network: EkzaNetwork;
  endpoint: string;
  explorerSuffix: string;
  setNetwork: (network: EkzaNetwork) => void;
  isMainnet: boolean;
};

const NetworkContext = createContext<NetworkContextValue | null>(null);

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [initialNetwork] = useState(readInitialNetwork);
  const [network, setNetworkState] = useState<EkzaNetwork>(initialNetwork.network);
  // Old local/env preferences are clamped silently. The notice is reserved
  // for an explicit click on an unavailable cluster in this session.
  const [blockedNetwork, setBlockedNetwork] = useState<EkzaNetwork | null>(null);
  const [noticeRevision, setNoticeRevision] = useState(0);

  useEffect(() => {
    persistSupportedNetwork();
  }, []);

  useEffect(() => {
    if (!blockedNetwork) return undefined;
    const timeout = window.setTimeout(() => setBlockedNetwork(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [blockedNetwork, noticeRevision]);

  const setNetwork = useCallback((next: EkzaNetwork) => {
    const resolved = resolveSupportedNetwork(next);
    setNetworkState(resolved.network);
    persistSupportedNetwork();
    if (resolved.blockedNetwork) {
      setBlockedNetwork(resolved.blockedNetwork);
      setNoticeRevision((revision) => revision + 1);
    }
  }, []);

  const value = useMemo<NetworkContextValue>(
    () => ({
      network,
      endpoint: endpointFor(network),
      explorerSuffix: explorerClusterSuffix(network),
      setNetwork,
      isMainnet: network === "mainnet-beta",
    }),
    [network, setNetwork]
  );

  return (
    <NetworkContext.Provider value={value}>
      {children}
      {blockedNetwork && (
        <div
          className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+1rem)] z-[10000] flex w-[min(92vw,30rem)] -translate-x-1/2 items-start justify-between gap-3 rounded-xl border border-amber-200/30 bg-[#17120a]/95 px-4 py-3 text-sm text-amber-50 shadow-2xl backdrop-blur"
          role="status"
          aria-live="polite"
        >
          <span>{MAINNET_UNAVAILABLE_MESSAGE}</span>
          <button
            type="button"
            onClick={() => setBlockedNetwork(null)}
            className="shrink-0 text-lg leading-none text-amber-100/70 hover:text-white"
            aria-label={tr("Dismiss network notice")}
          >
            ×
          </button>
        </div>
      )}
    </NetworkContext.Provider>
  );
}

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error("useNetwork must be used within NetworkProvider");
  return ctx;
}
