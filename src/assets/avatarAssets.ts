import { getIpfsGateway } from "../utils/ipfsGateway";
import type { NftMetadata } from "../types/nft";

const FALLBACK_IPFS_GATEWAYS = [
  "https://ekza.io/ipfs/",
  "https://dweb.link/ipfs/",
];

export function normalizeIpfsPath(value: string) {
  let next = value.trim();
  if (next.startsWith("ipfs://")) {
    next = next.slice("ipfs://".length);
  }
  if (next.startsWith("/")) {
    next = next.slice(1);
  }
  if (next.startsWith("ipfs/")) {
    next = next.slice("ipfs/".length);
  }
  if (next.startsWith("/")) {
    next = next.slice(1);
  }
  return next;
}

export function getIpfsGateways() {
  return [getIpfsGateway(), ...FALLBACK_IPFS_GATEWAYS].filter(
    (gateway, index, gateways) =>
      Boolean(gateway) && gateways.indexOf(gateway) === index
  );
}

export function buildAssetUrlCandidates(uri: string) {
  const trimmed = uri.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return [trimmed];
  }

  if (trimmed.startsWith("ar://")) {
    return [`https://arweave.net/${trimmed.slice("ar://".length)}`];
  }

  // Bundled/local static assets (e.g. default avatars served from /public),
  // referenced as a site-root path. These are never IPFS content, so don't
  // route them through a gateway — unlike "/ipfs/<cid>" which normalizeIpfsPath
  // still handles below.
  if (trimmed.startsWith("/") && !trimmed.startsWith("/ipfs/")) {
    return [trimmed];
  }

  const ipfsPath = normalizeIpfsPath(trimmed);
  return getIpfsGateways().map((gateway) =>
    gateway.endsWith("/") ? `${gateway}${ipfsPath}` : `${gateway}/${ipfsPath}`
  );
}

export function resolveAssetUrl(uri: string) {
  return buildAssetUrlCandidates(uri)[0] || "";
}

export function findAvatarModelUri(metadata?: NftMetadata) {
  if (!metadata) return "";

  const files = metadata.properties?.files;
  if (Array.isArray(files)) {
    const modelFile = files.find(
      (file) => file.type === "model/gltf-binary" || file.type === "model/vrm"
    );
    if (modelFile?.uri) return modelFile.uri;
  }

  return metadata.animation_url || "";
}
