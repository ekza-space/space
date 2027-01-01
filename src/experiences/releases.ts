import { tr } from "../i18n";
// A host catalogue can approve an exact native module. URLs supplied by room
// authors are always loaded as isolated frames, even when the digest is listed.
export type ExperienceRelease = {
  id: string;
  title: string;
  releaseId: string;
  manifest: string;
  mode: "scene" | "frame";
  listed: boolean;
};

const HASH = /^[0-9a-f]{64}$/;
const GAME_ID = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;
export const SCENE_RUNTIME = "react18-fiber8-three185";
export const limits = { catalog: 256 * 1024, manifest: 32 * 1024, scene: 4 * 1024 * 1024, frame: 16 * 1024 * 1024 };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resourceUrl(value: unknown, base: string, host: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) {
    throw new Error(tr("Некорректный адрес файла игры."));
  }
  const url = new URL(value, base);
  const sameOriginHttp = url.protocol === "http:" && url.origin === host &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !sameOriginHttp) || url.username || url.password || url.hash) {
    throw new Error(tr("Адрес файла игры не поддерживается."));
  }
  return url.href;
}

export function parseCatalog(input: unknown, catalogUrl: string) {
  if (!record(input) || input.version !== 1 || !Array.isArray(input.entries) || input.entries.length > 1024) {
    throw new Error(tr("Несовместимый каталог игр."));
  }
  const revokedIds = input.revokedReleaseIds ?? [];
  if (!Array.isArray(revokedIds) || revokedIds.length > 4096 ||
      revokedIds.some(id => typeof id !== "string" || !HASH.test(id))) {
    throw new Error(tr("Некорректный список отозванных выпусков."));
  }
  const revoked = new Set<string>(revokedIds);
  const host = new URL(catalogUrl).origin;
  const seen = new Set<string>();
  const entries = input.entries.map((entry: unknown): ExperienceRelease => {
    if (!record(entry) || typeof entry.id !== "string" || !GAME_ID.test(entry.id) ||
        typeof entry.title !== "string" || !entry.title.trim() || entry.title.length > 120 ||
        typeof entry.releaseId !== "string" || !HASH.test(entry.releaseId) || seen.has(entry.releaseId) ||
        (entry.mode !== "scene" && entry.mode !== "frame") ||
        (entry.listed !== undefined && typeof entry.listed !== "boolean")) {
      throw new Error(tr("Некорректная запись в каталоге игр."));
    }
    seen.add(entry.releaseId);
    return {
      id: entry.id, title: entry.title.trim(), releaseId: entry.releaseId,
      manifest: resourceUrl(entry.manifest, catalogUrl, host), mode: entry.mode, listed: entry.listed !== false,
    };
  }).filter(entry => !revoked.has(entry.releaseId));
  return { entries, revoked };
}

export async function fetchBytes(url: string, max: number, signal: AbortSignal, fetcher: typeof fetch) {
  const response = await fetcher(url, {
    signal, cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body) throw new Error(tr("Не удалось загрузить выпуск ({0}).", response.status));
  if (Number(response.headers.get("content-length")) > max) {
    await response.body.cancel();
    throw new Error(tr("Файл игры превышает допустимый размер."));
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new Error(tr("Файл игры превышает допустимый размер."));
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export async function fetchCatalog(catalogUrl: string, signal: AbortSignal, fetcher = fetch) {
  const bytes = await fetchBytes(catalogUrl, limits.catalog, signal, fetcher);
  return parseCatalog(JSON.parse(new TextDecoder().decode(bytes)), catalogUrl);
}

async function hashOf(bytes: Uint8Array<ArrayBuffer>) {
  if (!globalThis.crypto?.subtle) throw new Error(tr("Для проверки игры откройте Space через HTTPS или localhost."));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

export async function checkedBytes(url: string, hash: string, max: number, signal: AbortSignal, fetcher: typeof fetch) {
  const bytes = await fetchBytes(url, max, signal, fetcher);
  if (await hashOf(bytes) !== hash) throw new Error(tr("Контрольная сумма выпуска не совпала."));
  signal.throwIfAborted();
  return bytes;
}

export function parseArtifact(bytes: Uint8Array, mode: ExperienceRelease["mode"], manifestUrl: string, host: string) {
  const manifest: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!record(manifest) || manifest.protocol !== 1 || typeof manifest.id !== "string" || !GAME_ID.test(manifest.id) ||
      typeof manifest.title !== "string" || !manifest.title.trim() || manifest.title.length > 120) {
    throw new Error(tr("Несовместимый манифест игры."));
  }
  const artifact = manifest[mode];
  if (!record(artifact) || typeof artifact.sha256 !== "string" || !HASH.test(artifact.sha256)) {
    throw new Error(tr("В выпуске отсутствует разрешённый вариант запуска."));
  }
  if (mode === "scene" && artifact.runtime !== undefined && artifact.runtime !== SCENE_RUNTIME) {
    throw new Error(tr("Выпуск требует другую версию R3F."));
  }
  const url = resourceUrl(mode === "scene" ? artifact.path : artifact.url, manifestUrl, host);
  return { id: manifest.id, title: manifest.title.trim(), url, sha256: artifact.sha256 };
}

function communityUrl(raw: string, host: string) {
  if (!/^https?:\/\//.test(raw) || /[\s\\#\u0000-\u001f\u007f]/u.test(raw) || raw.length > 512) {
    throw new Error(tr("Укажите полный HTTPS-адрес манифеста без пробелов и фрагмента."));
  }
  const normalized = resourceUrl(raw, host, host);
  if (new TextEncoder().encode(normalized).length > 512) throw new Error(tr("Адрес манифеста слишком длинный."));
  return normalized;
}

function checkRevocation(revoked: Set<string>, releaseId: string) {
  if (revoked.has(releaseId)) throw new Error(tr("Этот выпуск игры отозван."));
}

export async function inspectCommunity(raw: string, catalogUrl: string, signal: AbortSignal, fetcher = fetch) {
  const host = new URL(catalogUrl).origin;
  const manifestUrl = communityUrl(raw, host);
  const { revoked } = await fetchCatalog(catalogUrl, signal, fetcher);
  const bytes = await fetchBytes(manifestUrl, limits.manifest, signal, fetcher);
  const releaseId = await hashOf(bytes);
  signal.throwIfAborted();
  checkRevocation(revoked, releaseId);
  const { title } = parseArtifact(bytes, "frame", manifestUrl, host);
  return { title, releaseId, manifestUrl };
}

export async function fetchRelease(
  releaseId: string, catalogUrl: string, signal: AbortSignal,
  fetcher = fetch, directManifest?: string,
) {
  // A fresh lookup also observes withdrawn releases in rooms that are already open.
  if (!HASH.test(releaseId)) throw new Error(tr("Некорректный идентификатор выпуска."));
  const host = new URL(catalogUrl).origin;
  const { entries, revoked } = await fetchCatalog(catalogUrl, signal, fetcher);
  checkRevocation(revoked, releaseId);
  const entry = directManifest === undefined
    ? entries.find(item => item.releaseId === releaseId)
    : { mode: "frame" as const, manifest: communityUrl(directManifest, host), id: undefined };
  if (!entry) throw new Error(tr("Выпуск игры отсутствует в каталоге этого мира."));
  const { mode, manifest: manifestUrl } = entry;
  const manifest = await checkedBytes(manifestUrl, releaseId, limits.manifest, signal, fetcher);
  const artifact = parseArtifact(manifest, mode, manifestUrl, host);
  if (entry.id !== undefined && artifact.id !== entry.id) throw new Error(tr("Идентификатор игры не совпал."));
  const bytes = await checkedBytes(artifact.url, artifact.sha256, limits[mode], signal, fetcher);
  return { mode, bytes };
}
