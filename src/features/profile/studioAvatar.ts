import { tr } from "../../i18n";
/** Public, approved avatar delivery. Wallets and private ownership are separate. */
export const MAX_STUDIO_AVATAR_BYTES = 50 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/;

export type StudioLaunch = { avatarId: string; apiBase: string };
export type PublishedStudioAvatar = {
  avatarId: string;
  revisionId: string;
  name: string;
  license: string;
  attribution: string;
  sourceUrl: string;
  sourceSha256: string;
  sourceSizeBytes: number;
};

function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" ||
    host.endsWith(".local") || /^10\.\d+\.\d+\.\d+$/.test(host) ||
    /^192\.168\.\d+\.\d+$/.test(host) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
}

export function parseStudioLaunch(search: string): StudioLaunch | null {
  const params = new URLSearchParams(search);
  const avatarId = params.get("studioAvatar");
  const rawBase = params.get("studioApi");
  if (avatarId === null && rawBase === null) return null;
  if (!avatarId || !UUID.test(avatarId) || !rawBase || rawBase.length > 2048) {
    throw new Error(tr("This avatar link is incomplete. Open it again from Creator Studio."));
  }
  let base: URL;
  try { base = new URL(rawBase); } catch {
    throw new Error(tr("The avatar catalogue address is invalid."));
  }
  if ((base.protocol !== "https:" && !(base.protocol === "http:" && isLocalHost(base.hostname))) ||
      base.username || base.password || base.search || base.hash ||
      !base.pathname.replace(/\/$/, "").endsWith("/v1/studio")) {
    throw new Error(tr("Use an HTTPS avatar catalogue, or a local demo server."));
  }
  return { avatarId, apiBase: base.toString().replace(/\/$/, "") };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(tr("The catalogue returned an invalid avatar record."));
  }
  return value as Record<string, unknown>;
}

export function validateStudioManifest(value: unknown, launch: StudioLaunch): PublishedStudioAvatar {
  const avatar = record(value);
  const revision = record(avatar.revision);
  if (avatar.avatarId !== launch.avatarId || typeof revision.revisionId !== "string" ||
      !UUID.test(revision.revisionId) || avatar.currentRevisionId !== revision.revisionId ||
      revision.status !== "published") {
    throw new Error(tr("This avatar version is not currently published."));
  }
  if (typeof avatar.name !== "string" || !avatar.name.trim() || avatar.name.length > 120 ||
      typeof revision.sourceSha256 !== "string" || !SHA256.test(revision.sourceSha256) ||
      typeof revision.sourceSizeBytes !== "number" || !Number.isSafeInteger(revision.sourceSizeBytes) ||
      revision.sourceSizeBytes < 20 || revision.sourceSizeBytes > MAX_STUDIO_AVATAR_BYTES ||
      typeof revision.sourceUrl !== "string") {
    throw new Error(tr("The published model is missing a valid size or checksum."));
  }
  const base = new URL(launch.apiBase);
  let source: URL;
  try { source = new URL(revision.sourceUrl); } catch {
    throw new Error(tr("The published model address is invalid."));
  }
  if (source.origin !== base.origin || source.username || source.password || source.search || source.hash ||
      source.pathname !== `${base.pathname}/assets/${revision.sourceSha256}/source`) {
    throw new Error(tr("The model must come from this catalogue's verified asset store."));
  }
  return {
    avatarId: launch.avatarId,
    revisionId: revision.revisionId,
    name: avatar.name.trim(),
    license: typeof avatar.license === "string" ? avatar.license : "",
    attribution: typeof avatar.attribution === "string" ? avatar.attribution : "",
    sourceUrl: source.toString(),
    sourceSha256: revision.sourceSha256,
    sourceSizeBytes: revision.sourceSizeBytes,
  };
}

async function readBounded(response: Response, limit: number): Promise<Uint8Array> {
  const advertised = response.headers.get("content-length");
  if (advertised !== null && Number(advertised) > limit) {
    throw new Error(tr("The avatar download exceeds its allowed size."));
  }
  if (!response.body) throw new Error(tr("The avatar server returned an empty response."));
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error(tr("The avatar download exceeds its allowed size."));
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export async function loadStudioAvatar(
  launch: StudioLaunch,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
  cryptoProvider: Pick<Crypto, "subtle"> = globalThis.crypto,
): Promise<{ manifest: PublishedStudioAvatar; blob: Blob }> {
  if (!cryptoProvider?.subtle) {
    throw new Error(tr("Open Space over HTTPS or localhost to verify avatar downloads."));
  }
  const options: RequestInit = { signal, credentials: "omit", redirect: "error", cache: "no-store" };
  const response = await fetcher(`${launch.apiBase}/catalog/${launch.avatarId}`, options);
  if (!response.ok) {
    throw new Error(response.status === 404
      ? tr("This avatar is no longer published. Choose another avatar in Creator Studio.")
      : tr("The avatar catalogue is unavailable ({0}). Please retry.", response.status));
  }
  const jsonBytes = await readBounded(response, 1024 * 1024);
  const manifest = validateStudioManifest(JSON.parse(new TextDecoder().decode(jsonBytes)), launch);
  const asset = await fetcher(manifest.sourceUrl, options);
  if (!asset.ok) throw new Error(tr("The model could not be downloaded ({0}). Please retry.", asset.status));
  const bytes = await readBounded(asset, manifest.sourceSizeBytes);
  if (bytes.length !== manifest.sourceSizeBytes) throw new Error(tr("The model download is incomplete. Please retry."));
  const digest = await cryptoProvider.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== manifest.sourceSha256) throw new Error(tr("The downloaded model failed its checksum. Please retry."));
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== bytes.length) {
    throw new Error(tr("The published source is not a valid VRM/GLB model."));
  }
  return { manifest, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "model/gltf-binary" }) };
}
