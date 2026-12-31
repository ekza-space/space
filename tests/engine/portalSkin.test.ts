import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AnimationMixer, Box3 } from "three";
import { GLTFLoader } from "three-stdlib";
import { DEFAULT_AVATARS, ORBIT_AVATAR } from "../../src/features/avatar/defaultAvatars";
import { hubReference } from "../../src/features/avatar/hubCatalogue";
import * as library from "../../src/features/avatar/hubLibrary";
import { canUseSkin, prepareSkin } from "../../src/features/game-portals/skin";

const signal = new AbortController().signal;
const cid = hubReference("hub:Qm" + "a".repeat(44))!;
const read = (url: string) => readFileSync("public" + url);
const witch = read("/avatars/defaults/witch.glb");

function documentFor(bytes: Buffer) {
  return JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
}

function replaceDocument(bytes: Buffer, changes: object) {
  const json = Buffer.from(JSON.stringify({ ...documentFor(bytes), ...changes }));
  const padding = Buffer.alloc((4 - (json.length % 4)) % 4, 32);
  const out = Buffer.concat([
    bytes.subarray(0, 20),
    json,
    padding,
    bytes.subarray(20 + bytes.readUInt32LE(12)),
  ]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length + padding.length, 12);
  return new Uint8Array(out);
}

async function parseGeometry(bytes: ArrayBuffer) {
  const buffer = Buffer.from(bytes);
  const doc = documentFor(buffer);
  // Keep the entire rig but don't require a browser image decoder.
  const untextured = replaceDocument(buffer, {
    textures: [],
    images: [],
    materials: doc.materials.map(() => ({})),
  });
  return new GLTFLoader().parseAsync(untextured.buffer, "");
}

test("all built-in portal skins keep their native clips and land on the arena floor", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => new Response(new Uint8Array(read(url))));
  for (const { url } of DEFAULT_AVATARS) {
    assert.equal(canUseSkin(url), true);
    const skin = await prepareSkin(url, signal);
    const doc = documentFor(Buffer.from(skin));
    const root = doc.nodes[doc.scenes[0].nodes[0]];
    assert.deepEqual(root.rotation, doc.extensions?.VRM ? [0, 1, 0, 0] : undefined);
    const gltf = await parseGeometry(skin);
    assert.deepEqual(
      gltf.animations.map((clip) => clip.name),
      documentFor(read(url)).animations.map((c: { name: string }) => c.name)
    );
    const mixer = new AnimationMixer(gltf.scene);
    mixer.clipAction(gltf.animations.find((clip) => clip.name === "idle")!).play();
    mixer.update(0);
    gltf.scene.updateMatrixWorld(true);
    const { min, max } = new Box3().setFromObject(gltf.scene, true);
    assert.ok(Math.abs(min.y) < 0.001 && Math.abs(max.y - 1.8) < 0.001, url);
  }
});

test("CC0 Hub rigs without clips receive in-place motion on existing joints", async (t) => {
  const model = replaceDocument(witch, { animations: undefined });
  const verified = t.mock.method(library, "loadHubModel", async () => new Blob([model]));
  assert.ok(canUseSkin(cid));
  const result = await prepareSkin(cid, signal);
  assert.deepEqual(verified.mock.calls[0].arguments, [cid, signal]);
  const gltf = await parseGeometry(result);
  assert.deepEqual(
    gltf.animations.map((clip) => clip.name),
    ["idle", "walk", "cast"]
  );
  assert.ok(gltf.animations.every((clip) => clip.validate() && clip.tracks.length > 10));
});

test("VRM 1.0 rigs keep their authored extras and gain named gameplay clips", async (t) => {
  const avatar = documentFor(witch);
  const humanBones = Object.fromEntries(
    avatar.extensions.VRM.humanoid.humanBones.map(({ bone, node }: { bone: string; node: number }) => [
      bone,
      { node },
    ])
  );
  const model = replaceDocument(witch, {
    extensions: { VRMC_vrm: { humanoid: { humanBones } } },
    animations: [{ ...avatar.animations[0], name: "Mixamo" }],
  });
  t.mock.method(library, "loadHubModel", async () => new Blob([model]));
  const result = await prepareSkin(cid, signal);
  const gltf = await parseGeometry(result);
  assert.deepEqual(
    gltf.animations.map((clip) => clip.name),
    ["Mixamo", "idle", "walk", "cast"]
  );
  assert.equal(documentFor(Buffer.from(result)).nodes.at(-1).rotation, undefined);
});

test("private files, arbitrary URLs, incorrect references and cancelled requests never fetch", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected request");
  });
  for (const url of [
    "",
    "blob:local",
    "ekza-v2:avatar",
    "https://example.test/x.glb",
    cid + "?token=1",
    ORBIT_AVATAR.url + "#x",
  ]) {
    assert.equal(canUseSkin(url), false);
    await assert.rejects(prepareSkin(url, signal), /unsupported/);
  }
  await assert.rejects(prepareSkin(ORBIT_AVATAR.url, AbortSignal.abort()), { name: "AbortError" });
  assert.equal(request.mock.callCount(), 0);
});

test("a model must be a bounded GLB with no external image or buffer references", async (t) => {
  const bodies = [
    replaceDocument(witch, { images: [{ uri: "https://example.test/texture.png" }] }),
    replaceDocument(witch, { buffers: [{ uri: "file:///local.bin" }] }),
    new Uint8Array(8 * 1024 * 1024 + 1),
    new Uint8Array(20),
  ];
  t.mock.method(globalThis, "fetch", async () => new Response(bodies.shift()));
  for (let i = 0; i < 4; i++) await assert.rejects(prepareSkin(ORBIT_AVATAR.url, signal));
});
