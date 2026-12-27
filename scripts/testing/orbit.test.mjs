import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { AnimationMixer, Box3, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

test("Orbit loads offline and alternates foot contacts when walking and running", async () => {
  const bytes = await readFile(new URL("../../public/avatars/defaults/orbit.glb", import.meta.url));
  const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  checkGaits(scene, animations);
});

test("Orbit Kitten has grounded locomotion and retains the Nightshift greeting", async () => {
  const bytes = await readFile(new URL("../../public/avatars/defaults/orbit-kitten.glb", import.meta.url));
  // Skip image decoding in Node. Keep the GLB offsets, skin and animation data intact.
  const jsonEnd = 20 + bytes.readUInt32LE(12);
  const asset = JSON.parse(bytes.toString("utf8", 20, jsonEnd));
  assert.deepEqual(asset.meshes.map(m => m.name), ["Orbit Kitten"]);
  assert.ok(asset.animations.some(clip => clip.name.startsWith("Hop and Hello")));
  asset.materials = asset.materials.map(() => ({}));
  bytes.fill(32, 20, jsonEnd);
  bytes.write(JSON.stringify(asset), 20);
  const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  checkGaits(scene, animations);
});

function checkGaits(scene, animations) {
  const mixer = new AnimationMixer(scene);
  const meshes = [];
  scene.traverse(node => { if (node.isSkinnedMesh) meshes.push(node); });
  assert.ok(meshes.length > 0);
  const bounds = new Box3().setFromObject(scene, true);
  const height = bounds.max.y - bounds.min.y;
  assert.ok(Number.isFinite(height) && height > 0);
  const point = new Vector3();
  for (const state of ["idle", "walk", "run"]) {
    const clip = animations.find(item => item.name === state);
    assert.ok(clip?.duration > 0, state);
    for (const track of clip.tracks) {
      const n = track.getValueSize();
      assert.ok(track.values.slice(0, n).every((v, i) => Math.abs(v - track.values.at(i - n)) < 1e-4),
        state + " must loop seamlessly at " + track.name);
    }
    const action = mixer.clipAction(clip).play();
    const contacts = new Set();
    for (let i = 0; i < 32; i++) {
      mixer.setTime(i * clip.duration / 32);
      scene.updateMatrixWorld(true);
      const feet = [Infinity, Infinity];
      for (const mesh of meshes) {
        for (let j = 0; j < mesh.geometry.attributes.position.count; j++) {
          mesh.getVertexPosition(j, point).applyMatrix4(mesh.matrixWorld);
          const side = point.x < 0 ? 0 : 1;
          feet[side] = Math.min(feet[side], (point.y - bounds.min.y) / height);
        }
      }
      assert.ok(Math.min(...feet) > -0.01, "feet below the floor");
      if (state === "idle") assert.ok(Math.max(...feet) < 0.01, "idle must stay grounded");
      for (const side of [0, 1]) {
        if (feet[side] < 0.01 && feet[1 - side] > 0.05) contacts.add(side);
      }
    }
    if (state !== "idle") assert.equal(contacts.size, 2, "both legs must take a step");
    action.stop();
  }
}
