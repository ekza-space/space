import { clusterApiUrl } from "@solana/web3.js";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";

const cleanEnv = (value: string | undefined) => value?.trim() ?? "";

const readSolanaNetwork = (): WalletAdapterNetwork => {
  const raw = cleanEnv(import.meta.env.VITE_SOLANA_NETWORK);
  if (raw === WalletAdapterNetwork.Mainnet) return WalletAdapterNetwork.Mainnet;
  if (raw === WalletAdapterNetwork.Testnet) return WalletAdapterNetwork.Testnet;
  return WalletAdapterNetwork.Devnet;
};

export const appConfig = {
  realtime: {
    socketUrl: cleanEnv(import.meta.env.VITE_SOCKET_URL),
    productionSocketUrl: "https://wss.ekza.io",
  },
  solana: {
    network: readSolanaNetwork(),
    endpointOverride: cleanEnv(import.meta.env.VITE_SOLANA_RPC_URL),
  },
  performance: {
    grassInstances: Number(import.meta.env.VITE_GRASS_INSTANCES || 50000),
    lowEndGrassInstances: Number(
      import.meta.env.VITE_LOW_END_GRASS_INSTANCES || 12000
    ),
  },
} as const;

export function getSocketUrl() {
  if (appConfig.realtime.socketUrl) return appConfig.realtime.socketUrl;
  return import.meta.env.PROD ? appConfig.realtime.productionSocketUrl : "";
}

export function getSolanaEndpoint() {
  return (
    appConfig.solana.endpointOverride ||
    clusterApiUrl(appConfig.solana.network)
  );
}
