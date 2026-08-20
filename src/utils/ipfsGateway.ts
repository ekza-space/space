/** Public IPFS gateway base URL (path segment after host must end with `/ipfs/`). */
export const DEFAULT_IPFS_GATEWAY = "https://ekza.mypinata.cloud/ipfs/";

/**
 * Active gateway: `VITE_IPFS_GATEWAY` or {@link DEFAULT_IPFS_GATEWAY}.
 * Ensures a trailing slash for safe concatenation with CID/path.
 */
export function getIpfsGateway(): string {
  const raw = (import.meta.env.VITE_IPFS_GATEWAY as string | undefined)?.trim();
  const base = raw || DEFAULT_IPFS_GATEWAY;
  return base.endsWith("/") ? base : `${base}/`;
}

/** CID or path after `ipfs/` (no leading slash). */
export function ipfsGatewayUrl(cidOrPath: string): string {
  const path = cidOrPath.replace(/^\/+/, "");
  return `${getIpfsGateway()}${path}`;
}
