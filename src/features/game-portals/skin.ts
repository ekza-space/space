import { AnimationMixer, Box3, Object3D, Quaternion } from "three";
import { GLTFLoader, type GLTF } from "three-stdlib";
import { loadSharedHumanoidClips, retargetHumanoidClips } from "@ekza/avatar-renderer";
import { DEFAULT_AVATARS } from "../avatar/defaultAvatars";
import { checkHubModel, hubChoice } from "../avatar/hubCatalogue";
import { loadHubModel } from "../avatar/hubLibrary";

const LIMIT = 8 * 1024 * 1024;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const bundled = new Set(DEFAULT_AVATARS.map((entry) => entry.url));

// A Hub CID is a candidate only. loadHubModel verifies membership in the
// pinned CC0 catalogue, size and digest before any bytes pass to a game.
export function canUseSkin(avatar: string): boolean {
  return bundled.has(avatar) || !!hubChoice(avatar);
}

type Document = {
  asset: { version: string };
  buffers: { byteLength: number; uri?: string }[];
  images?: { uri?: string; bufferView?: number }[];
  extensions?: {
    VRM?: { humanoid?: { humanBones: { bone: string; node: number }[] } };
    VRMC_vrm?: { humanoid: { humanBones: Record<string, { node: number }> } };
  };
  materials?: unknown[];
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: object[];
  accessors: object[];
  bufferViews: object[];
  animations?: { name?: string }[];
};

function unpack(bytes: ArrayBuffer) {
  if (bytes.byteLength > LIMIT) throw new Error("Skin too large");
  checkHubModel(new Uint8Array(bytes));
  const view = new DataView(bytes);
  const word = (offset: number) => view.getUint32(offset, true);
  const end = 20 + word(12);
  // Some older Hub files omit JSON padding. Read by declared lengths and
  // always re-encode both chunks on a four-byte boundary for the game.
  if (
    word(16) !== JSON_CHUNK ||
    word(end + 4) !== BIN_CHUNK ||
    word(end) % 4 ||
    end + 8 + word(end) !== bytes.byteLength
  )
    throw new Error("Invalid GLB chunks");
  const doc: Document = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, end - 20)));
  const binary = new Uint8Array(bytes, end + 8);
  if (
    doc.asset.version !== "2.0" ||
    doc.buffers.length !== 1 ||
    doc.buffers[0].uri !== undefined ||
    Math.ceil(doc.buffers[0].byteLength / 4) * 4 !== binary.length ||
    doc.images?.some((image) => image.uri !== undefined || !Number.isInteger(image.bufferView))
  ) {
    throw new Error("Expected a self-contained avatar");
  }
  return { doc, binary };
}

function pack(doc: object, parts: Uint8Array[]) {
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const binLength = parts.reduce((total, part) => total + part.length, 0);
  const length = 28 + jsonLength + binLength;
  if (length > LIMIT) throw new Error("Skin too large");
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  [0x46546c67, 2, length, jsonLength, JSON_CHUNK].forEach((word, i) => view.setUint32(i * 4, word, true));
  bytes.set(json, 20);
  bytes.fill(32, 20 + json.length, 20 + jsonLength);
  view.setUint32(20 + jsonLength, binLength, true);
  view.setUint32(24 + jsonLength, BIN_CHUNK, true);
  let offset = 28 + jsonLength;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes.buffer;
}

// Hub avatars generally ship in T-pose without clips. Bake the same
// in-place motion Space uses onto the original joints for a plain glTF player.
// Keep model geometry, textures, credits and authored clips intact.
async function addMotion(doc: Document, gltf: GLTF, parts: Uint8Array[]) {
  const legacy = doc.extensions?.VRM?.humanoid;
  const rig = doc.extensions?.VRMC_vrm?.humanoid;
  if (!legacy && !rig) return;
  const humanBones =
    legacy?.humanBones ?? Object.entries(rig?.humanBones ?? {}).map(([bone, { node }]) => ({ bone, node }));
  const nodes = new Map<number, Object3D>();
  gltf.scene.traverse((object) => {
    const index = gltf.parser.associations.get(object)?.nodes;
    if (index !== undefined) nodes.set(index, object);
  });
  const bones = new Map(humanBones.map(({ bone, node }) => [bone, nodes.get(node)]));
  const needed = new Set(["idle", "walk", "cast"]);
  for (const clip of gltf.animations) needed.delete(clip.name.toLowerCase());
  const clips = retargetHumanoidClips(
    (await loadSharedHumanoidClips()).filter((clip) => needed.has(clip.name)),
    { getNormalizedBoneNode: (name) => bones.get(name) ?? null },
    { flipYaw: !!legacy, hipsPosition: false }
  );
  if (!clips.length) throw new Error("Unsupported avatar rig");
  doc.buffers[0].byteLength = parts[0].byteLength;
  function append(values: Float32Array, type: "SCALAR" | "VEC4") {
    const view = { buffer: 0, byteOffset: doc.buffers[0].byteLength, byteLength: values.byteLength };
    doc.buffers[0].byteLength += values.byteLength;
    parts.push(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
    return (
      doc.accessors.push({
        bufferView: doc.bufferViews.push(view) - 1,
        componentType: 5126,
        type,
        ...(type === "SCALAR"
          ? { count: values.length, min: [values[0]], max: [values[values.length - 1]] }
          : { count: values.length / 4 }),
      }) - 1
    );
  }
  const byId = new Map(Array.from(nodes, ([index, node]) => [node.uuid, { index, node }]));
  const baked = clips.map((clip) => {
    const channels = [],
      samplers = [];
    for (const track of clip.tracks) {
      const joint = byId.get(track.name.split(".")[0]);
      if (!joint) throw new Error("Missing avatar joint");
      const { index, node } = joint;
      // The SDK drives normalized bones. Conjugate rotations into the
      // original parent's frame, preserving any non-identity bind pose.
      const parent = node.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
      const inverse = parent.clone().invert();
      const q = new Quaternion();
      for (let i = 0; i < track.values.length; i += 4) {
        q.fromArray(track.values, i)
          .premultiply(inverse)
          .multiply(parent)
          .multiply(node.quaternion)
          .normalize()
          .toArray(track.values, i);
      }
      channels.push({ sampler: samplers.length, target: { node: index, path: "rotation" } });
      samplers.push({ input: append(track.times, "SCALAR"), output: append(track.values, "VEC4") });
    }
    return { name: clip.name, channels, samplers };
  });
  doc.animations = [...(doc.animations ?? []), ...baked];
}

async function normalize(bytes: ArrayBuffer, signal: AbortSignal) {
  const { doc, binary } = unpack(bytes);
  // Measure skinned vertices, including nonstandard origins like Orbit's.
  // Avoid decoding the texture set twice on phones.
  const geometry = pack(
    {
      ...doc,
      extensions: undefined,
      images: [],
      textures: [],
      materials: doc.materials?.map(() => ({})),
    },
    [binary]
  );
  const gltf = await new GLTFLoader().parseAsync(geometry, "");
  signal.throwIfAborted();
  const idle = gltf.animations.find((clip) => clip.name.toLowerCase() === "idle");
  if (idle) {
    const mixer = new AnimationMixer(gltf.scene);
    mixer.clipAction(idle).play();
    mixer.update(0);
  }
  gltf.scene.updateMatrixWorld(true);
  const { min, max } = new Box3().setFromObject(gltf.scene, true);
  const height = max.y - min.y;
  if (!Number.isFinite(height) || height <= 0) throw new Error("Invalid avatar height");
  const parts = [binary];
  if (!idle) await addMotion(doc, gltf, parts);
  const scale = 1.8 / height;
  const scene = doc.scenes[doc.scene ?? 0];
  const root = doc.nodes.push({
    name: "SpaceAvatar",
    children: scene.nodes,
    translation: [0, -min.y * scale, 0],
    scale: [scale, scale, scale],
    ...(doc.extensions?.VRM ? { rotation: [0, 1, 0, 0] } : {}),
  });
  scene.nodes = [root - 1];
  // The receiving client spawns scene zero.
  doc.scenes = [scene];
  doc.scene = 0;
  signal.throwIfAborted();
  return pack(doc, parts);
}

export async function prepareSkin(avatar: string, signal: AbortSignal): Promise<ArrayBuffer> {
  signal.throwIfAborted();
  if (!canUseSkin(avatar)) throw new Error("Private or unsupported avatar");
  let bytes: ArrayBuffer;
  if (bundled.has(avatar)) {
    const response = await fetch(avatar, { signal, redirect: "error", credentials: "omit" });
    if (!response.ok || Number(response.headers.get("content-length")) > LIMIT)
      throw new Error("Avatar unavailable");
    bytes = await response.arrayBuffer();
  } else {
    bytes = await (await loadHubModel(avatar, signal)).arrayBuffer();
  }
  signal.throwIfAborted();
  return normalize(bytes, signal);
}
