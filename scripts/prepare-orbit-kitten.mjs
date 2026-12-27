// Build the Nightshift LOD from ekza-visual-development/models/orbit-kitten.
// This is intentionally specific to the standalone, tightly packed EKZA rig.
import { addKittenClips } from "./kitten-motion.mjs";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";

const source = await readFile(
  process.argv[2] ?? "../ekza-visual-development/models/orbit-kitten/Orbit-Kitten.glb",
);
assert.equal(source.toString("ascii", 0, 4), "glTF");
const jsonEnd = 20 + source.readUInt32LE(12);
const asset = JSON.parse(source.toString("utf8", 20, jsonEnd));
assert.equal(asset.meshes.length, 1);
assert.equal(asset.skins[0].joints.length, 26);
assert.match(asset.animations[0].name, /Hop and Hello/);
const chunks = asset.bufferViews.map((v) => {
  assert.ok(!v.byteStride && !v.buffer);
  const offset = jsonEnd + 8 + (v.byteOffset ?? 0);
  return source.subarray(offset, offset + v.byteLength);
});
const access = (i) => asset.accessors[i];
const array = (i) => {
  const a = access(i),
    b = chunks[a.bufferView];
  assert.ok(!a.byteOffset && !a.sparse);
  const Type = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType];
  return new Type(b.buffer, b.byteOffset, b.length / Type.BYTES_PER_ELEMENT);
};
await MeshoptSimplifier.ready;
let triangles = 0;
for (const { attributes, indices, material } of asset.meshes[0].primitives) {
  const xyz = array(attributes.POSITION),
    original = array(indices);
  const name = asset.materials[material].name;
  // Spend the budget on the ears and silhouette. Leave facial details at full resolution.
  const fraction =
    { Cream: 0.56, Citrine: 0.14, Lavender: 0.32, Rib: 0.38, Cable: 0.3, Laces: 0.5 }[name] ?? 1;
  const [filtered] = MeshoptSimplifier.simplify(
    original,
    xyz,
    3,
    3 * Math.floor((original.length * fraction) / 3),
    0.012,
  );
  const [remap, count] = MeshoptSimplifier.compactMesh(filtered);
  assert.ok(filtered.length && count < 65536);
  const index = access(indices);
  assert.equal(index.componentType, 5123);
  chunks[index.bufferView] = Buffer.from(new Uint16Array(filtered).buffer);
  index.count = filtered.length;
  triangles += index.count / 3;
  for (const i of Object.values(attributes)) {
    const a = access(i),
      data = array(i),
      width = data.length / a.count;
    const out = new data.constructor(count * width);
    for (const [prev, next] of remap.entries()) {
      if (next < count) out.set(data.subarray(prev * width, (prev + 1) * width), next * width);
    }
    if (i === attributes.POSITION) {
      for (let axis = 0; axis < 3; axis++) {
        const values = out.filter((_, n) => n % 3 === axis);
        a.min[axis] = Math.min(...values);
        a.max[axis] = Math.max(...values);
      }
    }
    a.count = count;
    chunks[a.bufferView] = Buffer.from(out.buffer);
  }
}

// Preserve original skin weights, animation, tangent space, and the six embedded textures.
addKittenClips(asset, chunks);
const pad = (n) => (4 - (n % 4)) % 4;
let size = 0;
const bin = Buffer.concat(
  chunks.flatMap((chunk, i) => {
    Object.assign(asset.bufferViews[i], { byteOffset: size, byteLength: chunk.length });
    const padding = Buffer.alloc(pad(chunk.length));
    size += chunk.length + padding.length;
    return [chunk, padding];
  }),
);
asset.buffers[0].byteLength = bin.length;
const data = Buffer.from(JSON.stringify(asset));
const json = Buffer.concat([data, Buffer.alloc(pad(data.length), 32)]);
const words = (...values) => Buffer.from(new Uint32Array(values).buffer);
const output = Buffer.concat([
  words(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a),
  json,
  words(bin.length, 0x004e4942),
  bin,
]);
await writeFile(new URL("../public/avatars/defaults/orbit-kitten.glb", import.meta.url), output);
console.log({ triangles, bytes: output.length });
