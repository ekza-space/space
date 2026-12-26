import { test } from "node:test";
import assert from "node:assert/strict";
import { worldFor } from "../../src/analytics/first-party/session";
import { nightInvite, parseInvite, arenaOrigin } from "../../src/features/multiplayer/invite";
import { invitation } from "../../src/features/portal-hall/servers";
const hash = "#nightshift=east-1.ABCDEFGHJK23";
test("Nightshift invites survive Portal Hall and keep codes out of analytics", () => {
  const origin = "https://space.ekza.io";
  assert.deepEqual(nightInvite(hash), { node: "east-1", code: "ABCDEFGHJK23" });
  assert.deepEqual(parseInvite(" EAST-1.abcdefghjk23 "), nightInvite(hash));
  assert.equal(worldFor("/space/1", hash), "nightshift");
  assert.equal(worldFor("/space/2", hash), "room");
  assert.deepEqual(invitation(origin + "/space/1" + hash, origin), { kind: "room", room: "1", hash });
  assert.equal(invitation(origin + "/space/2" + hash, origin), null);
  assert.equal(invitation(origin + "/space/1" + hash + "?extra", origin), null);
});
test("A room fragment cannot select an arbitrary socket endpoint", () => {
  for (const bad of [
    "#nightshift",
    hash + ".xyz",
    hash.replace("east-1", "test.example"),
    hash.replace("23", "01"),
  ])
    assert.equal(nightInvite(bad), null);
  for (const bad of [
    "javascript:void(0)",
    "https://user@node.test",
    "http://node.test",
    "https://node.test/a",
    "https://node.test?x",
  ])
    assert.equal(arenaOrigin(bad), null);
  for (const good of ["local", "http://127.0.0.1:2345", "https://east.example"])
    assert.equal(arenaOrigin(good), good);
});
