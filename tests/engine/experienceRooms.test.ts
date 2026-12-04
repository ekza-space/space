import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";

import { loadRoomProgramState, saveRoomProgramState } from "../../src/features/world-builder/storage";
import type { RoomAssetInstance, RoomProgramState } from "../../src/features/world-builder/types";

const game: RoomAssetInstance = {
  id: "table-1", kind: "experience", label: "Компьютрониум", color: "#ffc478",
  position: [0, 1, -4], rotation: [0, 0, 0], scale: [1, 1, 1], releaseId: "ac".repeat(32),
};
const legacy: RoomProgramState = { version: 1, environmentId: "studio-grid", objects: [], updatedAt: 1 };
const upgraded: RoomProgramState = { ...legacy, version: 2, objects: [game] };

it("recovers legacy drafts and preserves upgraded placements across a legacy tab write", () => {
  const keys = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: {
    getItem: (key: string) => keys.get(key) ?? null,
    setItem: (key: string, value: string) => keys.set(key, value),
  } } });
  try {
    saveRoomProgramState("7", legacy);
    assert.deepEqual(loadRoomProgramState("7"), legacy);
    saveRoomProgramState("7", upgraded);
    keys.set("ekza.roomProgram.v1.7", JSON.stringify(legacy));
    assert.deepEqual(loadRoomProgramState("7"), upgraded);
    assert.equal(loadRoomProgramState("8").objects.length, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

it("publishes both room versions and rejects malformed release references before pinning", async (t) => {
  const publish = require(join(process.cwd(), "api/publish.js"));
  const originalJwt = process.env.PINATA_JWT;
  process.env.PINATA_JWT = "test-only";
  t.after(() => {
    if (originalJwt === undefined) delete process.env.PINATA_JWT;
    else process.env.PINATA_JWT = originalJwt;
  });
  const pinned: {schema: string; state: RoomProgramState}[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    pinned.push(JSON.parse(String(init.body)).pinataContent);
    return Response.json({ IpfsHash: "test-cid" });
  });
  const submit = async (state: RoomProgramState, writerVersion?: number) => {
    let code = 0;
    const res = { setHeader() {}, json() {}, status(status: number) { code = status; return this; } };
    await publish({ method: "POST", body: { spaceId: 7, state, writerVersion } }, res);
    return code;
  };
  assert.equal(await submit(legacy), 200);
  assert.equal(await submit(upgraded), 409);
  assert.equal(await submit(upgraded, 2), 200);
  const community = { ...game, manifestUrl: "https://studio.example/experience/manifest.json" };
  assert.equal(await submit({ ...upgraded, objects: [community] }, 2), 200);
  for (const manifestUrl of ["http://studio.example/x", "javascript:0", "https://user:pass@foo.example/x", "https://example.test/x#"]) {
    assert.equal(await submit({ ...upgraded, objects: [{ ...game, manifestUrl }] }), 400);
  }
  assert.equal(await submit({ ...upgraded, version: 1 }), 400);
  assert.equal(await submit({ ...upgraded, objects: [{ ...game, releaseId: "https://example.test/code.js" }] }), 400);
  assert.equal(await submit({ ...upgraded, objects: [game, game] }), 400);
  assert.deepEqual(pinned.map(item => item.schema), ["ekza.space.state.v1", "ekza.space.state.v2", "ekza.space.state.v2"]);
  assert.equal(pinned[1].state.objects[0].releaseId, game.releaseId);
  assert.equal(pinned[2].state.objects[0].manifestUrl, community.manifestUrl);
});
