import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clusterApiUrl } from "@solana/web3.js";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";

/**
 * Runtime-switchable Solana network. The active cluster lives in React state
 * (persisted to localStorage) so a tester can flip devnet ↔ mainnet in the UI
 * without a rebuild. Env vars provide the defaults and optional per-cluster
 * RPC overrides (public RPC throttles — mainnet should use a paid endpoint).
 */

export type EkzaNetwork = WalletAdapterNetwork;

const STORAGE_KEY = "ekza.network";

const cleanEnv = (value: string | undefined) => value?.trim() ?? "";

const parseNetwork = (raw: string | null | undefined): EkzaNetwork | null => {
  if (raw === WalletAdapterNetwork.Mainnet) return WalletAdapterNetwork.Mainnet;
  if (raw === WalletAdapterNetwork.Testnet) return WalletAdapterNetwork.Testnet;
  if (raw === WalletAdapterNetwork.Devnet) return WalletAdapterNetwork.Devnet;
  return null;
};

const defaultNetwork = (): EkzaNetwork =>
  parseNetwork(cleanEnv(import.meta.env.VITE_SOLANA_NETWORK)) ??
  WalletAdapterNetwork.Devnet;

const readStoredNetwork = (): EkzaNetwork => {
  if (typeof window === "undefined") return defaultNetwork();
  try {
    return parseNetwork(window.localStorage.getItem(STORAGE_KEY)) ?? defaultNetwork();
  } catch {
    return defaultNetwork();
  }
};

/** Per-cluster RPC override, falling back to the generic override then the public cluster URL. */
export function endpointFor(network: EkzaNetwork): string {
  const perCluster =
    network === WalletAdapterNetwork.Mainnet
      ? cleanEnv(import.meta.env.VITE_SOLANA_RPC_URL_MAINNET)
      : network === WalletAdapterNetwork.Devnet
        ? cleanEnv(import.meta.env.VITE_SOLANA_RPC_URL_DEVNET)
        : cleanEnv(import.meta.env.VITE_SOLANA_RPC_URL_TESTNET);
  const generic = cleanEnv(import.meta.env.VITE_SOLANA_RPC_URL);
  return perCluster || generic || clusterApiUrl(network);
}

export function explorerClusterSuffix(network: EkzaNetwork): string {
  return network === WalletAdapterNetwork.Mainnet ? "" : `?cluster=${network}`;
}

export const NETWORK_LABEL: Record<EkzaNetwork, string> = {
  [WalletAdapterNetwork.Mainnet]: "Mainnet",
  [WalletAdapterNetwork.Devnet]: "Devnet",
  [WalletAdapterNetwork.Testnet]: "Testnet",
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
  const [network, setNetworkState] = useState<EkzaNetwork>(() => readStoredNetwork());

  const setNetwork = useCallback((next: EkzaNetwork) => {
    setNetworkState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore private-mode storage failures
    }
  }, []);

  const value = useMemo<NetworkContextValue>(
    () => ({
      network,
      endpoint: endpointFor(network),
      explorerSuffix: explorerClusterSuffix(network),
      setNetwork,
      isMainnet: network === WalletAdapterNetwork.Mainnet,
    }),
    [network, setNetwork]
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error("useNetwork must be used within NetworkProvider");
  return ctx;
}
