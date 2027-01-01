import { checkedBytes, fetchBytes, limits, parseArtifact, parseCatalog } from "../../experiences/releases";
import { acceptsCourse } from "../kids/courses";
import { readGrant, type Grant } from "./learning";
import { gameId } from "./route";

// The curator controls this endpoint. Neither room data nor the game URL selects it.
export const registry = "https://raw.githubusercontent.com/ekza-space/space-games/main/catalog.json";
const pinned = /^https:\/\/raw\.githubusercontent\.com\/([a-zA-Z0-9-]+\/[a-zA-Z0-9._-]+)\/[a-f0-9]{40}\/(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)*manifest\.json$/;

export type ApprovedGame = {
  app?: Grant;
  id: string;
  title: string;
  releaseId: string;
  manifest: string;
  source: string;
};

function decode(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export function parseRegistry(raw: unknown): ApprovedGame[] {
  const { entries } = parseCatalog(raw, registry);
  const records = (raw as { entries: Array<Record<string, unknown>> }).entries;
  // parseCatalog also supports relative native module paths in room manifests.
  // The shared shelf accepts only canonical, independently pinned frame URLs.
  for (const item of records) {
    if (item.mode !== "frame" || typeof item.manifest !== "string" ||
        !pinned.test(item.manifest) || new URL(item.manifest).href !== item.manifest)
      throw new Error("Unpinned portal manifest");
  }
  const grants = new Map(records.map(row => [row.releaseId, row]));
  const seen = new Set<string>();
  return entries.filter(entry => entry.listed).map(({ id, title, mode, releaseId, manifest }) => {
    const source = pinned.exec(manifest)?.[1];
    if (!source || manifest.length > 512 || mode !== "frame" || !gameId.test(id) ||
        title.length > 80 || seen.has(id) || /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(title) ||
        (id === "nightshift" && source !== "ekza-space/nightshift")) {
      throw new Error("Invalid portal catalog");
    }
    seen.add(id);
    const row = grants.get(releaseId);
    const reserved = id === "nightshift";
    const app = !reserved && row?.listed === true ? readGrant(row.app) : undefined;
    if (!acceptsCourse({id,source,app})) throw new Error("Unexpected Kids publisher or schema");
    return { id, title, manifest, releaseId, source, ...(app && { app }) };
  });
}

export async function listGames(signal: AbortSignal, fetcher: typeof fetch = fetch) {
  return parseRegistry(decode(await fetchBytes(registry, limits.catalog, signal, fetcher)));
}

// Always resolve again on launch. Revoked, hidden or removed releases cannot be
// launched by stale cards. Never use the native scene path for external catalogs.
export async function fetchGame(id: string, signal: AbortSignal, fetcher: typeof fetch = fetch, kids = false) {
  const entry = (await listGames(signal, fetcher)).find(item => item.id === id);
  if (!entry || (kids && !entry.app)) throw new Error("Game unavailable");
  const { manifest, releaseId } = entry;
  const data = await checkedBytes(manifest, releaseId, limits.manifest, signal, fetcher);
  const frame = parseArtifact(data, "frame", manifest, new URL(registry).origin);
  if (frame.id !== id || frame.title !== entry.title || frame.url !== new URL("./frame.html", manifest).href) {
    throw new Error("Game does not match the reviewed release");
  }
  const bytes = await checkedBytes(frame.url, frame.sha256, limits.frame, signal, fetcher);
  return { entry, bytes };
}
