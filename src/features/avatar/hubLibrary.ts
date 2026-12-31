import { tr } from "../../i18n";
import { downloadVerifiedRendition } from "@ekza/ts-sdk/passport";
import type { AvatarModel } from "@ekza/ts-sdk/web";
import { HUB_GATEWAY, checkHubModel, parseHubCatalogue, type HubAvatar } from "./hubCatalogue";

// hub.ekza.io/library/build-info.json publishes the content-addressed, CORS-enabled copy.
const snapshot = {
  url: HUB_GATEWAY + "QmYyU32LJcf19n6RsfaTQUmkKMTocfD24VEN88BsnwLwE1",
  sha256: "ff5025f507208c49b4e300f73f5273081a46b3c1ae0282d401bb052af2f8f07a",
  sizeBytes: 767316,
};

async function download(file: typeof snapshot, format: string, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort);
  const timeout = setTimeout(abort, format === "json" ? 15000 : 60000);
  try {
    return await downloadVerifiedRendition({
      id: "sha256:" + file.sha256, sha256: file.sha256, url: file.url, sizeBytes: file.sizeBytes, format,
    }, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

let catalogue: Promise<HubAvatar[]> | undefined;
export function loadHubCatalogue() {
  return catalogue ??= download(snapshot, "json")
    .then(bytes => parseHubCatalogue(JSON.parse(new TextDecoder().decode(bytes))))
    .catch(error => {
      catalogue = undefined;
      throw error;
    });
}

// Keep one verified file for the picker-to-renderer handoff. Only the stable
// reference goes to local storage and to other players.
let recent: { reference: string; blob: Blob } | undefined;
export async function loadHubModel(reference: string, signal: AbortSignal) {
  if (recent?.reference === reference) return recent.blob;
  const item = (await loadHubCatalogue()).find(entry => entry.reference === reference);
  if (!item || signal.aborted) throw new Error(tr("Hub avatar unavailable"));
  const bytes = await download(item, "vrm", signal);
  checkHubModel(bytes);
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "model/gltf-binary" });
  if (!signal.aborted) recent = { reference, blob };
  return blob;
}

// Limit concurrent restores and remote players on room entry. An explicit
// choice in the picker has its own cancellable request and never queues here.
const loading = new Set<Promise<Blob>>();
export async function acquireHubAvatar(reference: string, signal: AbortSignal): Promise<AvatarModel> {
  while (loading.size >= 2 && !signal.aborted) {
    await Promise.race(loading).catch(() => undefined);
  }
  if (signal.aborted) throw new Error(tr("Hub avatar request cancelled"));
  const request = loadHubModel(reference, signal);
  loading.add(request);
  const blob = await request.finally(() => loading.delete(request));
  const objectUrl = URL.createObjectURL(blob);
  return { objectUrl, release: () => URL.revokeObjectURL(objectUrl) };
}
