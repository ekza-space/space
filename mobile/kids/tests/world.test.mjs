import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mobileKitten } from "../world/model.mjs";
import { clampPoint, distance, doorstep, gatesFor, pathTo, spawn } from "../world/paths.mjs";

test("each gate can be reached from spawn and every other doorway in both orientations", () => {
  for (const wide of [true,false]) {
    const gates = gatesFor(wide);
    for (const from of [spawn(wide), ...gates.map(doorstep)]) {
      for (const gate of gates) {
        const path = pathTo(from,gate,wide);
        assert.deepEqual(path.at(-1),doorstep(gate));
        for (const p of path) assert.ok(distance(p,clampPoint(p,wide))<.001);
        assert.ok(distance(gate,doorstep(gate)) > .66);
        assert.ok(distance(gate,doorstep(gate)) < 1.86);
      }
    }
  }
});

test("mobile model contains only the embedded rig, mesh, materials and animation", async () => {
  const full = await readFile(new URL("../../../public/avatars/defaults/orbit-kitten.glb",import.meta.url));
  const result = mobileKitten(full);
  assert.equal(result.readUInt32LE(8),result.length);
  assert.ok(result.length < full.length * .7);
  const scene = JSON.parse(result.subarray(20,20+result.readUInt32LE(12)));
  assert.equal(scene.images,undefined);
  assert.equal(scene.textures,undefined);
  assert.equal(scene.buffers[0].uri,undefined);
  assert.ok(scene.animations.some(clip => clip.name === "run"));
  for (const view of scene.bufferViews)
    assert.ok(view.byteOffset + view.byteLength <= scene.buffers[0].byteLength);
});
