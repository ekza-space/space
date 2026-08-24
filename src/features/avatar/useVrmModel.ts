// VRM loading on top of the app's plain glTF pipeline (see character.tsx).
//
// three@0.139 is too old for @pixiv/three-vrm's modern (1.x+) API, which
// needs three >=0.149 and ships a GLTFLoader.register() plugin. We use the
// legacy 0.6.x branch instead (peer range three@^0.137.4, satisfied by our
// 0.139.2) which only understands VRM 0.x (the "VRM" glTF extension) via an
// async `VRM.from(gltf)` factory rather than a loader plugin. VRM 1.0 files
// (glTF extension "VRMC_vrm") are detected but not enhanced — they still
// render as plain glTF (see detectVrmKind / character.tsx AvatarModel).
//
// Multiplayer note: several remote players can reference the exact same
// avatar URL. A VRM's humanoid/springBoneManager/blendShapeProxy hold direct
// references to specific bone Object3D nodes from ONE parsed glTF graph, so
// if two VRM instances were built from the very same parsed result (as
// drei's cached useGLTF result would give us), their spring-bones/expression
// managers would both drive the bones of a single, only-one-of-them-visible
// scene graph instead of each player's own displayed mesh. To keep every
// instance's spring-bones/expressions live on the mesh actually on screen,
// buildVrmInstance() re-parses the glTF independently for every caller,
// producing a fully independent scene graph + VRM feature managers each
// time. Network bytes are still deduped per URL via fetchModelBuffer, so
// repeat avatars (e.g. the bundled defaults) don't re-download.
import { useEffect, useState } from "react";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM } from "@pixiv/three-vrm";

export type VrmKind = "vrm0" | "vrm1" | "none";

type GltfJson = {
  extensions?: Record<string, unknown>;
  extensionsUsed?: string[];
} | null | undefined;

/**
 * Classifies an already-parsed glTF's JSON as VRM 0.x, VRM 1.x, or a plain
 * (non-VRM) glTF/glb — used to decide whether to attempt the VRM.from()
 * upgrade and whether the +Z-facing VRM 0.x correction is needed.
 */
export function detectVrmKind(json: GltfJson): VrmKind {
  if (!json) return "none";
  if (json.extensions && "VRM" in json.extensions) return "vrm0";
  const used = Array.isArray(json.extensionsUsed) ? json.extensionsUsed : [];
  if (used.includes("VRMC_vrm")) return "vrm1";
  return "none";
}

const DRACO_DECODER_PATH =
  "https://www.gstatic.com/draco/versioned/decoders/1.4.3/";

let sharedDracoLoader: DRACOLoader | null = null;
function getDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath(DRACO_DECODER_PATH);
  }
  return sharedDracoLoader;
}

// Raw bytes cached per URL — this is the only part shared across instances,
// so N players wearing the same avatar only hit the network/disk once.
const bufferCache = new Map<string, Promise<ArrayBuffer>>();

function fetchModelBuffer(url: string): Promise<ArrayBuffer> {
  let cached = bufferCache.get(url);
  if (!cached) {
    cached = fetch(url).then((response) => {
      if (!response.ok) {
        throw new Error(`Failed to fetch model (${response.status}): ${url}`);
      }
      return response.arrayBuffer();
    });
    // Don't poison the cache with a failed fetch — let the next attempt retry.
    cached.catch(() => bufferCache.delete(url));
    bufferCache.set(url, cached);
  }
  return cached;
}

function parseGltf(url: string, buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(getDracoLoader());
    const lastSlash = url.lastIndexOf("/");
    const resourcePath = lastSlash >= 0 ? url.slice(0, lastSlash + 1) : "";
    loader.parse(buffer, resourcePath, resolve, reject);
  });
}

/**
 * Builds one fully independent VRM instance for a VRM 0.x avatar at `url`.
 * Every call re-parses the glTF (see module doc above for why), so callers
 * should only invoke this once they already know (via detectVrmKind) that
 * the asset is worth the extra parse.
 */
export async function buildVrmInstance(url: string): Promise<VRM> {
  const buffer = await fetchModelBuffer(url);
  const gltf = await parseGltf(url, buffer);
  return VRM.from(gltf);
}

/**
 * Progressively upgrades a VRM 0.x avatar already showing as plain glTF
 * (via the caller's own useGLTF-backed clone) into a full VRM instance —
 * correct MToon materials, humanoid, expressions (blendShapeProxy) and
 * spring-bones. Returns null while loading, on non-VRM assets, or if the
 * upgrade fails (in which case the caller's plain glTF clone stays as the
 * permanent fallback — never a hard error).
 */
export function useVrmEnhancement(url: string, vrmKind: VrmKind): VRM | null {
  const [vrm, setVrm] = useState<VRM | null>(null);

  useEffect(() => {
    setVrm(null);
    if (vrmKind !== "vrm0" || !url) return;

    let cancelled = false;
    buildVrmInstance(url)
      .then((instance) => {
        if (cancelled) {
          instance.dispose();
          return;
        }
        console.log("[avatar] vrm enhanced", {
          url,
          humanoid: Boolean(instance.humanoid),
          expressions: Boolean(instance.blendShapeProxy),
          springBones: Boolean(instance.springBoneManager),
        });
        setVrm(instance);
      })
      .catch((error) => {
        console.warn(
          "[avatar] vrm enhancement failed, staying on base glTF",
          url,
          error
        );
      });

    return () => {
      cancelled = true;
    };
  }, [url, vrmKind]);

  // Dispose whichever instance this hook last produced once it's replaced
  // or the owning component unmounts.
  useEffect(() => {
    return () => {
      vrm?.dispose();
    };
  }, [vrm]);

  return vrm;
}
