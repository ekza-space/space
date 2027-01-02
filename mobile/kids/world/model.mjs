// Keep the original rig, clips, vertex colours and base materials, without
// uploading fabric normal maps for a character only ~60 screen pixels tall.
// No external textures, blob URLs or fetch permissions at runtime.
export function mobileKitten(source) {
  const size = source.readUInt32LE(12);
  const scene = JSON.parse(source.subarray(20, 20 + size));
  const binary = source.subarray(28 + size);
  const data = [];
  const offsets = new Map();
  let length = 0;
  const keep = new Set(scene.accessors.map(a => a.bufferView));
  scene.bufferViews = scene.bufferViews.filter((view, index) => {
    if (!keep.has(index)) return false;
    const bytes = binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    if (view.buffer || bytes.length !== view.byteLength) throw Error("Unexpected avatar buffer");
    const pad = (4 - bytes.length % 4) % 4;
    offsets.set(index, offsets.size);
    view.byteOffset = length;
    data.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return true;
  });
  for (const accessor of scene.accessors) {
    if (accessor.sparse || !offsets.has(accessor.bufferView)) throw Error("Unexpected avatar layout");
    accessor.bufferView = offsets.get(accessor.bufferView);
  }
  for (const material of scene.materials) {
    delete material.pbrMetallicRoughness.baseColorTexture;
    delete material.normalTexture;
  }
  delete scene.textures;
  delete scene.images;
  scene.buffers = [{ byteLength: length }];
  const raw = Buffer.from(JSON.stringify(scene));
  const json = Buffer.concat([raw,Buffer.alloc((4 - raw.length % 4) % 4,32)]);
  const header = Buffer.from(source.subarray(0,20));
  const bin = Buffer.from(source.subarray(20 + size,28 + size));
  header.writeUInt32LE(28 + json.length + length,8);
  header.writeUInt32LE(json.length,12);
  bin.writeUInt32LE(length,0);
  return Buffer.concat([header,json,bin,...data]);
}
