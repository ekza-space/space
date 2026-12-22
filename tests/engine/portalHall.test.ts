import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { approach, gates, HallSession, invitation, lobby, locateGate, routes, sensors } from "../../src/features/portal-hall/navigation";
import type { Vector3Tuple } from "../../src/engine/types";

test("each authored portal, marker and spawn in the optimized hall agrees with the destination registry", () => {
  const bytes = readFileSync("src/features/portal-hall/hall.glb");
  assert.ok(bytes.length < 1_100_000);
  const root = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const markers = root.nodes.filter((n: {name?: string}) => n.name?.startsWith("Trigger_"));
  assert.equal(markers.length, 9);
  assert.equal(gates.length, markers.length);
  assert.equal(new Set(gates.map(id => JSON.stringify(routes[id].target))).size, gates.length);
  for (const id of gates) {
    const { role, id: name, ...spec } = markers.find((n: {name: string}) => n.name === "Trigger_" + id).extras;
    assert.equal(role, "trigger");
    assert.equal(name, id);
    assert.deepEqual(spec, sensors[id]);
    const { spawn, yaw } = approach(id);
    assert.equal(locateGate(spawn).near, id);
    assert.equal(locateGate(spawn).enter, null);
    assert.ok(Math.abs(Math.sin(yaw) + spec.forward[0]) < .001);
  }
  const start = root.nodes.find((n: {name: string}) => n.name === "Spawn_Lobby");
  assert.deepEqual([lobby[0], 0, lobby[2]], start.extras.feet);
  assert.equal(root.meshes.length, 18);
  assert.equal(root.materials.length, 9);
  assert.equal(root.samplers[0].minFilter, 9728);
});

test("entry is edge-triggered, cannot fire at spawn, outside a jamb or while passing a shared tunnel", () => {
  const s = new HallSession();
  assert.equal(s.move(lobby), null);
  assert.equal(s.move([0, 2.04, 0]), "Origin");
  assert.equal(s.move([0, 2.04, 0]), null);
  assert.equal(s.move([1.9, 2.04, 0]), null);
  assert.equal(s.move([0, 8, 0]), null);
  for (const id of gates) {
    const { center } = sensors[id];
    const hit = locateGate(center as Vector3Tuple);
    assert.equal(hit.near, id);
    assert.equal(hit.enter, ["Stellar", "Relay"].includes(id) ? null : id);
  }
  s.map(true);
  s.go("Horizon");
  assert.equal(s.snapshot().map, false);
  assert.equal(s.snapshot().near, "Horizon");
  assert.equal(s.move(s.position), null);
  assert.equal(s.move(sensors.Horizon.center as Vector3Tuple), "Horizon");
});

test("invitations distinguish internal rooms and explicit external HTTPS navigation", () => {
  const read = (input: string) => invitation(input, "http://localhost:7103");
  assert.deepEqual(read(" #87 "), { kind: "room", room: "87" });
  assert.deepEqual(read("https://space.ekza.io/s/13?tracking=no"), { kind: "room", room: "13", hash: "" });
  assert.deepEqual(read("https://space.ekza.io/space/6#world=1"), { kind: "room", room: "6", hash: "#world=1" });
  const link = read("https://space.ekza.io.other.example/space/1");
  assert.equal(link?.kind, "external");
  assert.equal(link.url.hostname, "space.ekza.io.other.example");
  for (const bad of ["0", "01", "88888888", "https://space.ekza.io/mint", "https://space.ekza.io/s/2#bad",
    "http://untrusted.example", "https://secret@game.example", "javascript:alert(0)", "wss://game.example", "a".repeat(600)]) {
    assert.equal(read(bad), null);
  }
});
