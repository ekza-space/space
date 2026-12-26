import { tr } from "../i18n";
export type SolanaNetworkName = "devnet" | "testnet" | "mainnet-beta";

export const SUPPORTED_SOLANA_NETWORK = "devnet" as const;
export const MAINNET_UNAVAILABLE_MESSAGE =
  tr("Mainnet is not available yet. Ekza Space currently works on Devnet only.");

const KNOWN_NETWORKS = new Set<SolanaNetworkName>([
  "devnet",
  "testnet",
  "mainnet-beta",
]);

export function parseSolanaNetwork(value: unknown): SolanaNetworkName | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim() as SolanaNetworkName;
  return KNOWN_NETWORKS.has(normalized) ? normalized : null;
}

export type SupportedNetworkResolution = {
  network: typeof SUPPORTED_SOLANA_NETWORK;
  blockedNetwork: Exclude<SolanaNetworkName, typeof SUPPORTED_SOLANA_NETWORK> | null;
};

/**
 * Release policy while Space exists on devnet only. The first recognized
 * candidate records an unsupported choice so an interactive caller may show
 * a notice, but the active network is always devnet.
 */
export function resolveSupportedNetwork(
  ...candidates: unknown[]
): SupportedNetworkResolution {
  const requested = candidates
    .map(parseSolanaNetwork)
    .find((candidate): candidate is SolanaNetworkName => candidate !== null);

  return {
    network: SUPPORTED_SOLANA_NETWORK,
    blockedNetwork:
      requested && requested !== SUPPORTED_SOLANA_NETWORK ? requested : null,
  };
}

const clean = (value: string | undefined) => value?.trim() ?? "";

/**
 * Only the explicitly cluster-scoped override is accepted. A generic URL may
 * point at an old Mainnet deployment and is therefore never trusted here.
 */
export function resolveDevnetEndpoint(args: {
  devnetOverride?: string;
  publicDevnetEndpoint: string;
}): string {
  const devnetOverride = clean(args.devnetOverride);
  if (devnetOverride) return devnetOverride;
  return args.publicDevnetEndpoint;
}
