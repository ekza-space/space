/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_IPFS_GATEWAY?: string;
  readonly VITE_LOW_END_GRASS_INSTANCES?: string;
  readonly VITE_GRASS_INSTANCES?: string;
  readonly VITE_SOCKET_URL?: string;
  readonly VITE_SOLANA_NETWORK?: string;
  readonly VITE_SOLANA_RPC_URL_DEVNET?: string;
  readonly VITE_PASSPORT_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
