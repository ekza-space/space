import assert from "node:assert/strict";
import { test } from "node:test";
import { guestDestination, guestRooms } from "../../src/features/guest/rooms";
import { guestRoster, reviewedRoom } from "../../src/features/guest/policy";
import { STARTER_COURSE } from "../../src/features/world-builder/starterCourse";
import type { RoomProgramSyncPayload } from "../../src/realtime/protocol";

const rooms = guestRooms("1@0, 2@7");
const snapshot: RoomProgramSyncPayload = {
  roomId: "2", serverRevision: 7, maxWriterVersion: 0, state: { ...STARTER_COURSE.state, updatedAt: 123 },
};

test("guest builds require an explicit home revision and reject ambiguous configuration", () => {
  for (const value of ["", "2@0", "1@*", "1@0,1@2", "01@0", "1@-1", "1@99999999999999999", "1@1,"]) {
    assert.equal(guestRooms(value).size, 0, value);
  }
  assert.equal(rooms.get("1"), 0);
  assert.equal(guestDestination("/s/2", rooms), "2");
  assert.equal(guestDestination("/space/2", rooms), "2");
  for (const path of ["/mint", "/demo", "/s/02", "/space/3", "/s/2/mint", "/space/%32"]) {
    assert.equal(guestDestination(path, rooms), "1", path);
  }
});

test("guest rooms admit reviewed geometry only and close on a new revision", () => {
  assert.equal(reviewedRoom(rooms, snapshot)?.level.blocks.length, 4);
  assert.equal(reviewedRoom(rooms, { ...snapshot, maxWriterVersion: 3 }), null);
  assert.equal(reviewedRoom(rooms, { ...snapshot, maxWriterVersion: undefined }), null);
  assert.equal(reviewedRoom(rooms, { ...snapshot, roomId: "1", serverRevision: 0 }), null);
  assert.equal(reviewedRoom(rooms, { ...snapshot, serverRevision: 8 }), null);
  assert.equal(reviewedRoom(rooms, { ...snapshot, roomId: "9" }), null);
  for (const kind of ["link", "experience", "model"] as const) {
    const copy = structuredClone(snapshot);
    copy.state.objects[0].kind = kind;
    assert.equal(reviewedRoom(rooms, copy), null);
  }
  const invalid = structuredClone(snapshot);
  invalid.state.objects[0].rotation[0] = 1;
  assert.equal(reviewedRoom(rooms, invalid), null);
});

test("guest roster keeps live poses but never renders unreviewed profile data", () => {
  const motion = { position: [0, 1, 2] as [number, number, number], rotation: 0 };
  const roster = guestRoster({
    a: { nickname: "unreviewed", avatar: "https://example.com/other.glb", avatarHeightScale: 100, motion },
    b: { avatar: "/avatars/defaults/astronaut.glb" },
  });
  assert.equal(roster.a.nickname, "Guest");
  assert.equal(roster.a.avatar, "/avatars/defaults/witch.glb");
  assert.equal(roster.b.avatar, "/avatars/defaults/astronaut.glb");
  assert.notEqual(roster.a.avatarHeightScale, 100);
  assert.equal(roster.a.motion, motion);
});
