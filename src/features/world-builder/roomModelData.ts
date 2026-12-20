import { MODEL_LIMITS } from "./roomModelPool";

type Document = {
  buffers?: Array<{ byteLength: number; uri?: string }>;
  images?: Array<{ uri?: string }>;
  accessors?: Array<{ count: number; type: string }>;
  nodes?: unknown[];
  bufferViews?: Array<{ extensions?: { EXT_meshopt_compression?: { count: number; byteStride: number } } }>;
};

function bounded(value: number, max: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > max) {
    throw new Error("Room model exceeds size limit");
  }
  return value;
}

// Inspect the GLB JSON chunk before Three allocates sparse accessors or
// decompresses buffer views. The decoded scene is checked independently.
export function inspectModel(data: ArrayBuffer) {
  const view = new DataView(data);
  let text = new Uint8Array(data);
  if (view.getUint32(0, true) === 0x46546c67) {
    if (view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== data.byteLength ||
        view.getUint32(16, true) !== 0x4e4f534a) throw new Error("Invalid GLB");
    text = new Uint8Array(data, 20, view.getUint32(12, true));
  }
  const doc: Document = JSON.parse(new TextDecoder().decode(text));
  bounded(doc.nodes?.length ?? 0, 2048);
  bounded(doc.buffers?.length ?? 0, MODEL_LIMITS.resources);
  bounded(doc.bufferViews?.length ?? 0, 8192);
  bounded(doc.images?.length ?? 0, MODEL_LIMITS.resources);
  bounded(doc.accessors?.length ?? 0, 4096);
  const budget = MODEL_LIMITS.memory;
  let attributes = 0;
  let buffers = 0;
  let decodedViews = 0;
  const sizes: Record<string, number> = {
    SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16,
  };
  for (const accessor of doc.accessors ?? []) {
    const count = bounded(accessor.count, 1_000_000);
    attributes += count * sizes[accessor.type] * 4;
    bounded(attributes, budget);
  }
  for (const buffer of doc.buffers ?? []) {
    buffers += bounded(buffer.byteLength, budget);
    bounded(buffers, budget);
  }
  for (const bufferView of doc.bufferViews ?? []) {
    const compressed = bufferView.extensions?.EXT_meshopt_compression;
    if (compressed) {
      decodedViews += bounded(compressed.count, 1_000_000) * bounded(compressed.byteStride, 256);
      bounded(decodedViews, budget);
    }
  }
  const resources = new Set<string>();
  for (const part of [...(doc.buffers ?? []), ...(doc.images ?? [])]) {
    if (part.uri === undefined) continue;
    if (typeof part.uri !== "string" || !part.uri) throw new Error("Invalid glTF resource");
    // Inline resources are already included in the main document byte limit.
    if (!/^data:/i.test(part.uri)) resources.add(part.uri);
  }
  bounded(resources.size, MODEL_LIMITS.resources);
  return resources;
}

// Keep one download in flight per model, sharing the byte limit with every
// sidecar. Never hand unbounded network requests to Three's internal loaders.
export async function fetchModelData(url: string, signal: AbortSignal) {
  let remaining = MODEL_LIMITS.download;
  const blobs = new Map<string, string>();
  const dispose = () => {
    signal.removeEventListener("abort", dispose);
    blobs.forEach((value) => URL.revokeObjectURL(value));
    blobs.clear();
  };
  signal.addEventListener("abort", dispose, { once: true });
  async function read(target: URL) {
    if (signal.aborted) throw new Error("Room model cancelled");
    if (target.protocol !== "https:" && !(target.protocol === "http:" &&
        (target.hostname === "localhost" || target.hostname === "127.0.0.1"))) {
      throw new Error("Invalid room model URL");
    }
    const response = await fetch(target, { signal, credentials: "omit" });
    if (!response.ok || !response.body || Number(response.headers.get("content-length")) > remaining) {
      await response.body?.cancel();
      throw new Error("Room model download rejected");
    }
    const stream = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    try {
      while (true) {
        const { value, done } = await stream.read();
        if (done) break;
        remaining = bounded(remaining - value.byteLength, MODEL_LIMITS.download);
        chunks.push(value as Uint8Array<ArrayBuffer>);
      }
    } finally {
      await stream.cancel().catch(() => {});
    }
    return new Blob(chunks, { type: response.headers.get("content-type") || "" });
  }
  try {
    const data = await (await read(new URL(url))).arrayBuffer();
    if (signal.aborted) throw new Error("Room model cancelled");
    for (const uri of inspectModel(data)) {
      const resource = await read(new URL(uri, url));
      if (signal.aborted) throw new Error("Room model cancelled");
      blobs.set(uri, URL.createObjectURL(resource));
    }
    return {
      data,
      resolve(resource: string) {
        const blob = blobs.get(resource);
        if (blob) return blob;
        // Three creates temporary blob URLs for GLB-embedded images.
        if (/^(data|blob):/i.test(resource)) return resource;
        throw new Error("Unexpected model dependency");
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
