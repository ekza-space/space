import { tr } from "../../i18n";
// Public, freely reusable Hub models are custom VRMs, independent of Registry approvals.
export const HUB_GATEWAY = "https://ekza.mypinata.cloud/ipfs/";
const HUB_SUFFIX = "#ekza-hub";
const CID = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/;
// King Mutatio in the current Hub snapshot has trailing bytes outside the GLB container.
const INVALID_GLB = "d2370a5323ae34ab4ea825da454da89213da2a44ee339f0ed0c0fb1119a84dd5";

export type HubAvatar = {
  name: string;
  author: string;
  collection: string;
  preview: string;
  reference: string;
  url: string;
  sha256: string;
  sizeBytes: number;
  searchable: string;
};

// Persist identifiers only. Rebuild a reference from a valid CID and
// let the pinned catalogue check membership and the actual model bytes.
export function hubChoice(reference: string) {
  const cid = reference.slice(HUB_GATEWAY.length, -HUB_SUFFIX.length);
  return isHubReference(reference) && CID.test(cid) ? "hub:" + cid : undefined;
}

export function hubReference(choice: string) {
  const cid = choice.slice(4);
  if (choice.startsWith("hub:") && CID.test(cid)) return HUB_GATEWAY + cid + HUB_SUFFIX;
}

export function isHubReference(path: string) {
  return path.startsWith(HUB_GATEWAY) && path.endsWith(HUB_SUFFIX);
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function parseHubCatalogue(data: unknown): HubAvatar[] {
  if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1 ||
      !("items" in data) || !Array.isArray(data.items)) throw new Error(tr("Invalid Hub catalogue"));
  const avatars = new Map<string, HubAvatar>();
  for (const item of data.items) {
    if (!item || item.available !== true || item.license !== "CC0" || item.format !== "VRM") continue;
    const { name, author, collection_name: collection, modelCid, previewCid, modelSha256: sha256, bytes: sizeBytes } = item;
    if (![name, author, collection].every(value => typeof value === "string" && value.trim()) ||
        ![modelCid, previewCid].every(value => typeof value === "string" && CID.test(value)) ||
        typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256) || sha256 === INVALID_GLB ||
        !Number.isSafeInteger(sizeBytes) || sizeBytes < 12 || sizeBytes > 16 * 1024 * 1024) continue;
    const url = HUB_GATEWAY + modelCid;
    const tags = Array.isArray(item.tags) ? item.tags.filter((t: unknown) => typeof t === "string") : [];
    avatars.set(modelCid, {
      name, author, collection, preview: HUB_GATEWAY + previewCid, url, sha256, sizeBytes,
      // Plain HTTPS for older clients. New clients resolve the exact reference
      // against the pinned catalogue before fetching any model for a peer.
      reference: url + HUB_SUFFIX,
      searchable: [name, author, collection, ...tags].map(normalize).join(" "),
    });
  }
  if (!avatars.size) throw new Error(tr("No compatible Hub avatars"));
  return Array.from(avatars.values());
}

export function filterHubAvatars(items: HubAvatar[], query: string, collection: string) {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  return items.filter(item => (!collection || collection === item.collection) &&
    words.every(word => item.searchable.includes(word)));
}

export function checkHubModel(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || view.getUint32(0, true) !== 0x46546c67 ||
      view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.length) {
    throw new Error(tr("Invalid Hub model"));
  }
}
