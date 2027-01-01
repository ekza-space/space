import { LightCycle } from "../../src/features/portal-hall/lightCycle";
import { encode, LIMIT, protectedCell } from "../../src/features/orbit-isles/model";
import { arcadeGates } from "../../src/features/portal-hall/games";
import { bookmark, invitation } from "../../src/features/portal-hall/servers";
import { courses, startCourse } from "../../src/features/sky-trail/courses";
import { center, FINISH, START, starsOn, tileAt, WIDTH } from "../../src/features/sky-trail/model";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { islandGates, isIslandGate, gateDistance, islandCollider, openBridges } from "../../src/features/portal-hall/islands";
import { approach, gates, HallSession, lobby, locateGate, overhead, routes, sensors } from "../../src/features/portal-hall/navigation";
import type { Vector3Tuple } from "../../src/engine/types";

test("each authored portal, marker and spawn in the optimized hall agrees with the destination registry", () => {
  const bytes = readFileSync("src/features/portal-hall/hall.glb");
  assert.ok(bytes.length < 1_100_000);
  const root = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const markers = root.nodes.filter((n: {name?: string}) => n.name?.startsWith("Trigger_"));
  assert.equal(markers.length, 4);
  const authored = gates.filter(id => id !== "Nightshift" && !isIslandGate(id));
  assert.deepEqual(authored.sort(), arcadeGates.filter(id => id !== "Isles").sort());
  assert.equal(new Set(gates.map(id => JSON.stringify(routes[id].target))).size, gates.length);
  for (const id of authored) {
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
  assert.equal(root.meshes.length, 10);
  assert.equal(root.materials.length, 5);
  assert.equal(root.samplers[0].minFilter, 9728);
});

test("the Kids map pin is separated from adjacent gates in portrait and landscape", () => {
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1366, 768]]) {
    const { pins, wide } = overhead(width, height);
    const pin = pins.Kids;
    assert.ok(pin.left >= 44 && pin.left <= width - 44 && pin.top >= 44 && pin.top <= height - 44);
    for (const id of ["Piano", "Isles"] as const) {
      const other = pins[id];
      if (wide) assert.ok(Math.abs(other.left - pin.left) >= 100);
      else assert.ok(Math.abs(other.top - pin.top) >= 44);
    }
  }
});

test("invitations enter supported Kids activities only through Portal Hall", () => {
  const origin = "https://space.ekza.io";
  for (const hash of ["#kids", "#kids/letters", "#kids/math", "#kids/memory", "#kids/patterns"]) {
    assert.deepEqual(invitation(origin + "/space/1" + hash, origin), { kind: "room", room: "1", hash });
    assert.equal(invitation(origin + "/space/2" + hash, origin), null);
  }
  for (const hash of ["#kids/unknown", "#kids/letters?url=evil", "#kids/math/extra"]) {
    assert.equal(invitation(origin + "/space/1" + hash, origin), null);
  }
});

test("retired editors are replaced with the garden and the intercept game", () => {
  assert.deepEqual(routes.Isles.target, { kind:"scene", hash:"#garden" });
  assert.deepEqual(routes.Reef.target, { kind:"scene", hash:"#radar" });
});

test("retired portals have no visible sectors, invitations, courses or map discoveries", () => {
  const origin = "https://space.ekza.io";
  const removed = ["Dunes", "Amethyst", "Horizon", "Lagoon", "Origin"];
  const bytes = readFileSync("src/features/portal-hall/hall.glb");
  const asset = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  for (const id of removed) {
    assert.ok(!(id in sensors));
    assert.ok(!(id in routes));
    assert.ok(!asset.nodes.some((node: {extras?: {id?: string}}) => node.extras?.id === id));
  }
  for (const hash of ["#game=bloom", "#game=vault", "#run=sunset", "#run=ice"]) {
    assert.equal(invitation(origin + "/space/1" + hash, origin), null);
    assert.ok(!courses.some(c => c.hash === hash));
  }
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: { getItem: () => JSON.stringify([...removed, "Math"]) },
    });
    assert.deepEqual(new HallSession().snapshot().explored, ["Math"]);
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("Nightshift is at the end of the start bridge with a safe return facing the gate", () => {
  const s = new HallSession();
  assert.deepEqual(routes.Nightshift.target, { kind: "scene", hash: "#nightshift" });
  assert.equal(s.snapshot().near, null);
  const [x, y, z] = sensors.Nightshift.center;
  assert.equal(x, lobby[0]);
  assert.ok(z > lobby[2]);
  s.go("Nightshift");
  assert.equal(s.move(s.spawn), null);
  assert.equal(s.snapshot().near, "Nightshift");
  assert.ok(s.spawn[2] < z && Math.cos(s.yaw) < -.99);
  assert.equal(s.move([x, y, z - 2]), null);
  assert.equal(s.move([x, y, z + 2]), "Nightshift");
  assert.deepEqual(s.snapshot().explored, ["Nightshift"]);
  s.go(null);
  assert.equal(s.spawn, lobby);
});

test("entry is edge-triggered, cannot fire at spawn, outside a jamb or while passing a shared tunnel", () => {
  const s = new HallSession();
  assert.equal(s.move(lobby), null);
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
  s.go("Forest");
  assert.equal(s.snapshot().map, false);
  assert.equal(s.snapshot().near, "Forest");
  assert.equal(s.move(s.position), null);
  assert.equal(s.move(sensors.Forest.center as Vector3Tuple), "Forest");
});

test("invitations distinguish internal rooms and explicit external HTTPS navigation", () => {
  const read = (input: string) => invitation(input, "http://localhost:7103");
  assert.deepEqual(read(" #87 "), { kind: "room", room: "87" });
  assert.deepEqual(read("https://space.ekza.io/s/13?tracking=no"), { kind: "room", room: "13", hash: "" });
  assert.deepEqual(read("https://space.ekza.io/space/1#omoba"), { kind: "room", room: "1", hash: "#omoba" });
  assert.equal(read("https://space.ekza.io/space/2#omoba"), null);
  assert.equal(read("https://space.ekza.io/space/1#omoba=https://game.example"), null);
  for (const hash of ["#build","#world=1","#world=3","#trail=demo"]) assert.equal(read("https://space.ekza.io/space/6" + hash), null);
  const link = read("https://space.ekza.io.other.example/space/1");
  assert.equal(link?.kind, "external");
  assert.equal(link.url.hostname, "space.ekza.io.other.example");
  for (const bad of ["0", "01", "88888888", "https://space.ekza.io/mint", "https://space.ekza.io/s/2#bad",
    "http://untrusted.example", "https://secret@game.example", "javascript:alert(0)", "wss://game.example", "a".repeat(600)]) {
    assert.equal(read(bad), null);
  }
});

test("retired snapshots stay closed while supported invitations still open", () => {
  const origin = "https://space.ekza.io";
  const edits = new Map<number, number>();
  for (let i = 0; edits.size < LIMIT; i++) if (!protectedCell(i)) edits.set(i, 2);
  const hash = "#world=3." + encode(3, edits);
  const prefix = origin + "/space/1";
  assert.ok(hash.length > 6000);
  assert.equal(invitation(prefix + hash, origin), null);
  assert.equal(bookmark(prefix + hash, origin), null);
  assert.deepEqual(invitation(prefix + "#nightshift", origin), { kind: "room", room: "1", hash: "#nightshift" });
  assert.equal(invitation(origin + "/space/2#nightshift", origin), null);
  assert.equal(invitation(prefix + "#nightshift=1", origin), null);
  assert.deepEqual(routes.Forest.target, { kind: "scene", hash: "#forest" });
  assert.deepEqual(invitation(prefix + "#forest", origin), { kind: "room", room: "1", hash: "#forest" });
  assert.equal(invitation(origin + "/space/2#forest", origin), null);
  assert.equal(invitation(prefix + "#forest=1", origin), null);
  for (const course of courses) assert.equal(invitation(prefix + course.hash, origin)?.kind, "room");
  for (const bad of [prefix + hash.slice(0, -1), prefix + "#world=1.broken", prefix + "#trail=oops",
    prefix + "#run=oops", origin + "/space/2#run=pines", "https://game.example/" + hash]) {
    assert.equal(invitation(bad, origin), null);
  }
});

test("standalone games launch playable courses without editing the underlying draft", () => {
  for (const course of courses) {
    const session = startCourse(course, "1");
    const { board, mode, shared } = session.snapshot();
    assert.equal(mode, "play");
    assert.equal(shared, true);
    assert.equal(session.editable, false);
    const reached = new Set([START]);
    for (const i of reached) {
      for (const next of [i-1, i+1, i-WIDTH, i+WIDTH]) {
        const tile = tileAt(board, next);
        if (tile && Math.abs(i%WIDTH-next%WIDTH) <= 1 && Math.abs(tile.height-tileAt(board,i)!.height) <= 1) reached.add(next);
      }
    }
    const stars = starsOn(board);
    assert.ok(stars.length > 0);
    for (const i of [...stars, FINISH]) {
      assert.ok(reached.has(i), course.name + " unreachable tile " + i);
      const pos = center(i, tileAt(board,i)!.height);
      pos[1] += 1.25;
      session.visit(pos, i);
    }
    assert.equal(session.snapshot().mode, "won");
  }
});

test("only explicit room numbers or bare HTTPS origins can be pinned", () => {
  const save = (s: string) => bookmark(s, "https://space.ekza.io");
  assert.equal(save("https://space.ekza.io/s/8"), "8");
  assert.equal(save("https://play.example.org/"), "https://play.example.org");
  for (const text of ["https://friend.example.org/?key=example", "https://example.org/join/token",
    "https://space.ekza.io/space/5#world=2", "https://example.org/#private", "1"]) assert.equal(save(text), null);
});

test("a slow frame cannot skip a gate, but a respawn cannot enter one", () => {
  const s = new HallSession();
  const [x, y, z] = sensors.Nightshift.center;
  assert.equal(s.move([x,y,z-2]), null);
  assert.equal(s.move([x,y,z+2]), "Nightshift");
  assert.equal(s.move([x,y,z+3]), null);
  s.go(null);
  assert.equal(s.move([x,y,z+2]), null);
  s.move([x+3,y,z+2]);
  assert.equal(s.move([x+3,y,z-2]), null);
});

test("surprise visits all approaches without repeating or auto-launching", () => {
  const s = new HallSession();
  s.enter = () => assert.fail("a preview should never launch a game");
  for (let i = 1; i <= gates.length; i++) {
    s.map(true);
    s.surprise();
    const { preview, map, explored } = s.snapshot();
    assert.ok(preview);
    assert.equal(map, false);
    assert.equal(explored.length, i);
    assert.equal(s.move(s.position), null);
    assert.equal(s.snapshot().near, preview);
    assert.equal(s.yaw, approach(preview).yaw);
  }
  const last = s.snapshot().near;
  s.surprise();
  assert.notEqual(s.snapshot().near, last);
  assert.equal(s.snapshot().explored.length, gates.length);
});

test("arrivals stand apart, keep their spot and never teleport on roster changes", () => {
  const first = new HallSession(), second = new HallSession(), third = new HallSession();
  first.arrive([]);
  second.arrive([first.position]);
  third.arrive([undefined, second.position]);
  assert.equal(first.spawn, lobby);
  for (const a of [first, second, third]) {
    for (const b of [first, second, third]) {
      if (a !== b) assert.ok(Math.abs(a.spawn[0] - b.spawn[0]) > 1);
    }
    assert.equal(locateGate(a.spawn).near, null);
  }
  const positions: Vector3Tuple[] = [];
  for (let i = 0; i < 27; i++) {
    const guest = new HallSession();
    guest.arrive(positions);
    assert.ok(Math.abs(guest.spawn[0]) <= 1.55 && guest.spawn[2] > 5);
    assert.ok(!positions.some(p => Math.hypot(p[0] - guest.spawn[0], p[2] - guest.spawn[2]) < 1.4));
    positions.push(guest.spawn);
  }
  second.go("Forest");
  const atGate = second.position;
  second.arrive([]);
  assert.equal(second.position, atGate);
  second.go(null);
  const late = new HallSession();
  late.move([0, lobby[1], lobby[2] - 2]);
  late.arrive([first.position]);
  assert.equal(late.position[2], lobby[2] - 2);
  const replacement = new HallSession();
  replacement.arrive([second.position]);
  assert.notDeepEqual(replacement.spawn, second.spawn);
});

test("the meeting plaza and arrival path have no portal prompts or automatic transitions", () => {
  const hall = new HallSession();
  for (let z = lobby[2]; z >= -8; z -= .5) {
    assert.equal(hall.move([0, 2, z]), null);
    assert.equal(hall.snapshot().near, null);
  }
  for (const x of [-5, -3, 0, 3, 5]) {
    assert.equal(hall.move([x, 2, 2]), null);
    assert.equal(hall.move([x, 2, -2]), null);
    assert.equal(hall.snapshot().near, null);
  }
  assert.deepEqual(hall.snapshot().explored, []);
  hall.go("Math");
  hall.go(null);
  assert.equal(hall.snapshot().near, null);
});

test("each satellite has a walkable approach, its own trigger and a clear route to the hub", () => {
  const targets = { Agora: "#agora", Chess: "#club", Math: "#academy", Piano: "#piano", Omoba: "#omoba", Kids: "#kids" };
  const [positions, indices] = islandCollider();
  assert.ok(indices.length && indices.every(i => 3 * i + 2 < positions.length));
  for (const id of islandGates) {
    const hall = new HallSession();
    hall.go(id);
    if (id !== "Isles") assert.deepEqual(routes[id].target, { kind: "scene", hash: targets[id] });
    assert.deepEqual(locateGate(hall.spawn), { near: id, enter: null });
    assert.ok(Math.hypot(hall.spawn[0], hall.spawn[2]) > 25);
    const { center, forward } = sensors[id];
    for (let r = 11; r <= gateDistance - 1; r += 0.25) {
      const x = forward[0] * r,
        z = forward[2] * r;
      assert.equal(locateGate([x, 1.27, z]).enter, null);
      if (r < 14.3) continue;
      // A point belongs to a floor triangle when all three edge tests have
      // the same sign. The deck winding must also give an upward normal.
      let supported = false;
      for (let j = 0; j < indices.length; j += 3) {
        const a = indices[j] * 3,
          b = indices[j + 1] * 3,
          c = indices[j + 2] * 3;
        if (positions[a + 1] || positions[b + 1] || positions[c + 1]) continue;
        const inside = (u: number, v: number) =>
          (x - positions[u]) * (positions[v + 2] - positions[u + 2]) -
            (z - positions[u + 2]) * (positions[v] - positions[u]) >=
          -1e-4;
        if (inside(a, b) && inside(b, c) && inside(c, a)) {
          supported = true;
          break;
        }
      }
      assert.ok(supported, id + " missing floor at radius " + r);
    }
    assert.equal(hall.move([center[0] - forward[0] * 2, 1.27, center[2] - forward[2] * 2]), null);
    assert.equal(hall.move([center[0] + forward[0], 1.27, center[2] + forward[2]]), id);
  }
  for (let z = 18; z >= 2; z--) assert.equal(locateGate([0, 1.7, z]).enter, null);
});

test("the OMOBA and Kids bridges open their wall panels and preserve the adjoining railings", () => {
  const bytes = readFileSync("src/features/portal-hall/collision.glb");
  const end = 20 + bytes.readUInt32LE(12);
  const asset = JSON.parse(bytes.subarray(20, end).toString());
  const wall = asset.nodes.find((node: { extras: { role: string } }) => node.extras.role === "barrier");
  const primitive = asset.meshes[wall.mesh].primitives[0];
  const position = asset.accessors[primitive.attributes.POSITION], faces = asset.accessors[primitive.indices];
  assert.equal(faces.componentType, 5123);
  const offset = (index: number) => bytes.byteOffset + end + 8 + asset.bufferViews[index].byteOffset;
  const vertices = new Float32Array(bytes.buffer, offset(position.bufferView), 3 * position.count);
  const indices = new Uint32Array(new Uint16Array(bytes.buffer, offset(faces.bufferView), faces.count));
  const opened = openBridges(vertices, indices);
  function blocked(triangles: Uint32Array, lane: number, [dx, , dz]: number[]) {
    for (let i = 0; i < triangles.length; i += 3) {
      const points = [0, 1, 2].map(j => triangles[i + j] * 3);
      if (!points.every(j => Math.abs(vertices[j] * dx + vertices[j + 2] * dz - 14.36) < 1)) continue;
      const across = points.map(j => vertices[j] * dz - vertices[j + 2] * dx);
      if (Math.min(...across) <= lane && Math.max(...across) >= lane) return true;
    }
    return false;
  }
  for (const { forward } of [sensors.Omoba, sensors.Kids]) {
    assert.ok(blocked(indices, 0, forward));
    for (const lane of [-1.4, 0, 1.4]) assert.ok(!blocked(opened, lane, forward));
    for (const lane of [-2.4, 2.4]) assert.ok(blocked(opened, lane, forward));
  }
});

test("the walkable floor and barriers stop at the new ends of the bridges", () => {
  const bytes = readFileSync("src/features/portal-hall/collision.glb");
  const end = 20 + bytes.readUInt32LE(12);
  const asset = JSON.parse(bytes.subarray(20, end).toString());
  for (const node of asset.nodes) {
    const mesh = asset.meshes[node.mesh];
    const position = asset.accessors[mesh.primitives[0].attributes.POSITION];
    const start = end + 8 + asset.bufferViews[position.bufferView].byteOffset;
    const points = Array.from({ length: position.count }, (_, i) => {
      const offset = start + i * 12;
      return [bytes.readFloatLE(offset), bytes.readFloatLE(offset + 8)];
    });
    if (node.extras.role === "barrier") {
      assert.ok(points.every(([x, z]) => Math.hypot(x, z) > 10), "no invisible walls in the plaza");
    }
    for (const [x, z] of points) {
      if (Math.hypot(x, z) < 15) continue;
      assert.ok(z > -47, "no invisible continuation past the two tunnels");
      assert.ok(!(x > 15 && z < 0 && z > -x), "no eastern bridge");
      assert.ok(!(x < -5 && z > 15), "no south-west bridge");
    }
    for (const id of ["Stellar", "Relay"] as const) {
      const [dx, , dz] = sensors[id].forward;
      assert.ok(points.some(([x, z]) => x * dx + z * dz > 44 && Math.abs(x * dz - z * dx) < 2));
    }
  }
});

test("the hall uses a ten-minute wall-clock cycle, independent of join time and manual overrides", () => {
  const sky = new LightCycle();
  const phases = [0, 150_000, 300_000, 450_000, 600_000];
  const values = phases.map(t => {
    sky.update("auto", t);
    return [sky.daylight.value, sky.twilight.value, sky.elevation.value];
  });
  assert.deepEqual(values[0], [1, 0, 1]);
  assert.deepEqual(values[2], [0, 0, -1]);
  assert.deepEqual(values[0], values[4]);
  for (const i of [1, 3]) {
    assert.ok(values[i][0] > 0 && values[i][0] < 1);
    assert.ok(values[i][1] > .99);
  }
  sky.update("night", 0);
  assert.equal(sky.daylight.value, 0);
  sky.update("day", 300_000);
  assert.equal(sky.daylight.value, 1);
  sky.update("auto", 27 * 600_000 + 300_000);
  assert.equal(sky.daylight.value, 0);
});

test("lighting persists locally without changing another visitor's view or moving the player", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const entries = new Map<string, string>();
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: { getItem: () => "invalid", setItem: entries.set.bind(entries) },
    });
    const first = new HallSession(), other = new HallSession();
    const before = first.snapshot();
    first.setLightMode("night");
    assert.deepEqual(first.snapshot(), { ...before, lightMode: "night" });
    assert.equal(other.snapshot().lightMode, "auto");
    Object.defineProperty(globalThis, "localStorage", { value: {getItem: entries.get.bind(entries)} });
    assert.equal(new HallSession().snapshot().lightMode, "night");
    Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("disabled"); } });
    const guest = new HallSession();
    guest.setLightMode("day");
    assert.equal(guest.snapshot().lightMode, "day");
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
