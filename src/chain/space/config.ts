import { PublicKey } from "@solana/web3.js";

const cleanEnv = (value: string | undefined) => value?.trim() ?? "";

/** `solana_ekza_space` program id. Same on devnet and mainnet. */
export const SPACE_PROGRAM_ID = new PublicKey(
  cleanEnv(import.meta.env.VITE_SPACE_PROGRAM_ID) ||
    "2WtuXG6AX3erRp6eK5WiSTEEBec5zprQ7qLyLENfMQEH"
);

/** Explorer cluster query for links (`?cluster=devnet`), empty on mainnet. */
export function explorerClusterSuffix(network: string): string {
  return network === "mainnet-beta" ? "" : `?cluster=${network}`;
}
