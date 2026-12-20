import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { cloneRoomModel, inspectScene, loadRoomModel } from "../../src/features/world-builder/roomModel";
import { textureDimensions } from "../../src/features/world-builder/roomTexture";
import { fetchModelData, inspectModel } from "../../src/features/world-builder/roomModelData";
import { MODEL_LIMITS, ModelLoadQueue, RoomModelPool, type ModelSource } from "../../src/features/world-builder/roomModelPool";

const url = "https://example.test/models/car.gltf";
const fakeModel = (): ModelSource<string> => ({
  scene: "source", memory: 4096, triangles: 1000, draws: 2, dispose() {},
});

test("GLB metadata is bounded before parsing geometry", () => {
  const bytes = readFileSync("public/avatars/defaults/witch.glb");
  assert.equal(inspectModel(Uint8Array.from(bytes).buffer).resources.size, 0);
  assert.throws(() => inspectModel(new ArrayBuffer(1)));
  for (const doc of [
    { accessors: [{ count: 2_000_000, type: "VEC3" }] },
    { buffers: [{ byteLength: MODEL_LIMITS.memory + 1 }] },
    { images: Array(100).fill({ uri: "a.png" }) },
    { bufferViews: [{ extensions: { EXT_meshopt_compression: { count: 999999, byteStride: 200 } } }] },
  ]) {
    assert.throws(() => inspectModel(new TextEncoder().encode(JSON.stringify(doc)).buffer));
  }
});

test("glTF resolves relative dependencies once and revokes their temporary URLs", async (t) => {
  const requests: string[] = [];
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (target: URL) => {
    requests.push(String(target));
    if (String(target) !== url) return new Response(new Uint8Array([1, 2]));
    return Response.json({
      buffers: [{ byteLength: 2, uri: "./model.bin" }],
      images: [{ uri: "../albedo.png" }, { uri: "../albedo.png" }],
    });
  });
  const data = await fetchModelData(url, new AbortController().signal);
  assert.deepEqual(requests, [url, "https://example.test/models/model.bin", "https://example.test/albedo.png"]);
  assert.throws(() => data.resolve("https://other.test/evil.png"));
  const blob = data.resolve("./model.bin");
  assert.equal((await realFetch(blob)).status, 200);
  data.dispose();
  await assert.rejects(realFetch(blob));
});

test("broken, oversized and unbounded chunked responses fail locally", async (t) => {
  const replies = [
    new Response(null, { status: 404 }),
    new Response("{}", { headers: { "content-length": String(MODEL_LIMITS.download + 1) } }),
    Response.json({ buffers: [{ byteLength: 10, uri: "data.bin" }] }),
    new Response(new ReadableStream({
      start(controller) {
        const chunk = new Uint8Array(MODEL_LIMITS.download / 2);
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    })),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  for (let i = 0; i < 3; ++i) {
    await assert.rejects(fetchModelData(url, new AbortController().signal));
  }
  assert.equal(replies.length, 0);
});

test("room placements borrow a single source and release only after the last object", async () => {
  const geometry = new THREE.BoxGeometry();
  const texture = new THREE.Texture();
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const source = new THREE.Group();
  source.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material));
  const disposed: string[] = [];
  geometry.addEventListener("dispose", () => disposed.push("geometry"));
  texture.addEventListener("dispose", () => disposed.push("texture"));
  material.addEventListener("dispose", () => disposed.push("material"));
  let loads = 0;
  const pool = new RoomModelPool(async () => { loads++; return inspectScene(source); });
  const first = pool.acquire(url);
  const second = pool.acquire(url);
  const a = cloneRoomModel(await first.ready, "a");
  const b = cloneRoomModel(await second.ready, "b");
  assert.equal(loads, 1);
  assert.equal(a.scene.children[0].userData.ekzaRoomObjectId, "a");
  assert.equal(b.scene.children[0].userData.ekzaRoomObjectId, "b");
  assert.equal((b.scene.children[0] as THREE.Mesh).geometry, geometry);
  a.dispose();
  first.release();
  first.release();
  assert.deepEqual(disposed, []);
  b.dispose();
  second.release();
  assert.deepEqual(disposed.sort(), ["geometry", "material", "texture"]);
});

test("decoded limits charge instanced triangles and oversized textures", () => {
  const material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 10_000);
  assert.throws(() => inspectScene(mesh), /budget/);
  const texture = new THREE.Texture();
  texture.image = { width: MODEL_LIMITS.textureSide + 1, height: 1 };
  const textured = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ map: texture }));
  assert.throws(() => inspectScene(textured), /budget/);
});

test("parallelism, abort, late parser results and failed requests remain isolated", async () => {
  const signals: AbortSignal[] = [];
  const finish: Array<(model: ModelSource<string>) => void> = [];
  const pool = new RoomModelPool<string>((_, signal) =>
    new Promise((resolve) => { signals.push(signal); finish.push(resolve); }));
  const handles = Array.from({ length: MODEL_LIMITS.parallel + 1 }, (_, i) => pool.acquire(String(i)));
  assert.equal(signals.length, MODEL_LIMITS.parallel);
  handles[0].release();
  assert.equal(signals[0].aborted, true);
  await assert.rejects(handles[0].ready);
  assert.equal(signals.length, MODEL_LIMITS.parallel, "an aborted but running decoder still occupies a slot");
  let late = 0;
  finish[0]({ ...fakeModel(), dispose() { late++; } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(signals.length, handles.length);
  for (const resolve of finish.slice(1)) resolve(fakeModel());
  for (const handle of handles.slice(1)) {
    assert.equal(await handle.ready, "source");
    handle.release();
  }
  assert.equal(late, 1);
});

test("a stalled decoder times out even when it ignores AbortSignal", async () => {
  const pool = new RoomModelPool<string>(() => new Promise(() => {}), 10);
  const handle = pool.acquire(url);
  await assert.rejects(handle.ready, /timed out/);
  handle.release();
});

test("duplicate models share memory but each placement uses triangle budget", async () => {
  const pool = new RoomModelPool(async () => ({ ...fakeModel(), triangles: MODEL_LIMITS.triangles, memory: MODEL_LIMITS.memory }));
  const count = Math.floor(MODEL_LIMITS.roomTriangles / MODEL_LIMITS.triangles);
  const handles = Array.from({ length: count }, () => pool.acquire(url));
  await Promise.all(handles.map((handle) => handle.ready));
  const extra = pool.acquire(url);
  await assert.rejects(extra.ready, /geometry limit/);
  extra.release();
  handles.forEach((handle) => handle.release());
  const next = pool.acquire(url);
  assert.equal(await next.ready, "source");
  next.release();
});

test("GLTFLoader can parse a fetched glTF with its relative binary resource", async (t) => {
  const original = globalThis.fetch;
  const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const document = {
    asset: { version: "2.0" },
    buffers: [{ uri: "triangle.bin", byteLength: triangle.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: triangle.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, type: "VEC3", count: 3, min: [0, 0, 0], max: [1, 1, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    nodes: [{ mesh: 0 }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };
  t.mock.method(globalThis, "fetch", async (request: URL | Request) => {
    if (String(request) === url) return Response.json(document);
    if (String(request) === "https://example.test/models/triangle.bin") return new Response(triangle.buffer);
    assert.ok(request instanceof Request && request.url.startsWith("blob:"));
    return original(request);
  });
  // Node does not expose the browser's ProgressEvent used by Three's FileLoader.
  if (!globalThis.ProgressEvent) {
    Object.defineProperty(globalThis, "ProgressEvent", { value: Event, configurable: true });
    t.after(() => { Reflect.deleteProperty(globalThis, "ProgressEvent"); });
  }
  const model = await loadRoomModel(url, new AbortController().signal);
  assert.equal(model.triangles, 1);
  assert.equal(model.memory, triangle.byteLength);
  assert.equal(model.scene.children.length, 1);
  model.dispose();
});

test("room memory eviction handles repeated visits and oversized rooms", async () => {
  let disposed = 0;
  const pool = new RoomModelPool(async () => ({
    ...fakeModel(), memory: MODEL_LIMITS.memory, dispose() { disposed++; },
  }));
  for (let i = 0; i < 20; i++) {
    const a = pool.acquire("a");
    const b = pool.acquire("b");
    await Promise.all([a.ready, b.ready]);
    const c = pool.acquire("c");
    await assert.rejects(c.ready, /memory limit/);
    c.release();
    a.release();
    b.release();
    assert.equal(disposed, (i + 1) * 3);
  }
});

test("navigation shares decode slots, drops expired jobs and never reuses an old scene", async () => {
  const loads = new ModelLoadQueue();
  const started: string[] = [];
  const disposed: string[] = [];
  const finish: Array<() => void> = [];
  const load = (name: string) => new Promise<ModelSource<string>>(resolve => {
    started.push(name);
    finish.push(() => resolve({ ...fakeModel(), scene: name, dispose: () => { disposed.push(name); } }));
  });
  const before = new RoomModelPool(load, 1000, loads);
  const previous = ["a", "b", "c"].map(name => before.acquire(name));
  const wait = Promise.all(previous.map(handle => assert.rejects(handle.ready)));
  previous.forEach(handle => handle.release());
  await wait;
  const expired = new RoomModelPool(load, 10, loads).acquire("expired");
  await assert.rejects(expired.ready, /timed out/);
  expired.release();
  const next = new RoomModelPool(load, 1000, loads).acquire("a");
  assert.deepEqual(started, ["a", "b", "c"]);
  finish[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(started, ["a", "b", "c", "a"]);
  assert.deepEqual(disposed, ["a"]);
  finish.slice(1).forEach(done => done());
  assert.equal(await next.ready, "a");
  next.release();
  assert.deepEqual(disposed.sort(), ["a", "a", "b", "c"]);
});

function pngHeader(width: number, height: number) {
  const png = Buffer.alloc(24);
  png.write("89504e470d0a1a0a0000000d49484452", "hex");
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  return png;
}

test("texture sizes match real JPEG and WebP files and both simple WebP layouts", () => {
  assert.deepEqual(textureDimensions(readFileSync("public/textures/grass/blade_diffuse.jpg")), [128, 2048]);
  assert.deepEqual(textureDimensions(readFileSync("public/avatars/defaults/thumbs/witch.webp")), [229, 320]);
  const webp = Buffer.alloc(32);
  webp.write("RIFF");
  webp.write("WEBPVP8L", 8);
  webp[20] = 0x2f;
  webp.writeUInt32LE((999 << 14) + 2048, 21);
  assert.deepEqual(textureDimensions(webp), [2049, 1000]);
  webp.write("VP8 ", 12);
  webp.writeUInt16LE(512, 26);
  webp.writeUInt16LE(4096, 28);
  assert.deepEqual(textureDimensions(webp), [512, 4096]);
  assert.equal(textureDimensions(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), undefined);
});

test("embedded GLB textures are charged before the model decoder runs", () => {
  const glb = readFileSync("public/models/platform.glb");
  const length = glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20, 20 + length).toString());
  const offset = 28 + length + doc.bufferViews[doc.images[0].bufferView].byteOffset;
  assert.deepEqual(textureDimensions(glb.subarray(offset)), [740, 740]);
  assert.doesNotThrow(() => inspectModel(Uint8Array.from(glb).buffer));
  glb.writeUInt32BE(MODEL_LIMITS.textureSide + 1, offset + 16);
  assert.throws(() => inspectModel(Uint8Array.from(glb).buffer), /dimension limit/);
});

test("inline textures respect side, offset and aggregate memory limits", () => {
  const data = (doc: unknown) => new TextEncoder().encode(JSON.stringify(doc)).buffer;
  const uri = (bytes: Buffer) => "data:application/octet-stream;base64," + bytes.toString("base64");
  const huge = pngHeader(1, 4096);
  assert.throws(() => inspectModel(data({ images: [{ uri: uri(huge) }] })), /dimension limit/);
  const padded = Buffer.concat([Buffer.alloc(7), huge]);
  assert.throws(() => inspectModel(data({
    buffers: [{ uri: uri(padded), byteLength: padded.length }],
    bufferViews: [{ buffer: 0, byteOffset: 7, byteLength: huge.length }],
    images: [{ bufferView: 0 }],
  })), /dimension limit/);
  const images = [2048, 2047, 2046].map(width => ({ uri: uri(pngHeader(width, 2048)) }));
  assert.doesNotThrow(() => inspectModel(data({ images: images.slice(0, 2) })));
  assert.throws(() => inspectModel(data({ images })), /memory limit/);
});

test("direct images and images packed into sidecar buffers are checked before rendering", async t => {
  const huge = pngHeader(8192, 512);
  const replies = [
    Response.json({ images: [{ uri: "albedo.png" }] }),
    new Response(huge),
    Response.json({
      buffers: [{ uri: "packed.bin", byteLength: huge.length + 5 }],
      bufferViews: [{ buffer: 0, byteOffset: 5, byteLength: huge.length }],
      images: [{ bufferView: 0 }],
    }),
    new Response(Buffer.concat([Buffer.alloc(5), huge])),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  for (let i = 0; i < 2; i++) {
    await assert.rejects(fetchModelData(url, new AbortController().signal), /dimension limit/);
  }
  assert.equal(replies.length, 0);
});
