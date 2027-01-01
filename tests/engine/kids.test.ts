import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activities,
  doors,
  doorAt,
  doorIds,
  KidsSession,
  kidsRoute,
  linkTo,
  spawn,
  type Door,
} from "../../src/features/kids/session";
import { gameRoute } from "../../src/features/game-portals/route";
import { approach, locateGate, routes } from "../../src/features/portal-hall/navigation";

test("the island and its four doors stay separate from the public catalog and other rooms", () => {
  assert.deepEqual(routes.Kids.target, { kind: "scene", hash: "#kids" });
  assert.equal(kidsRoute("#kids", "1"), "hub");
  for (const id of activities) {
    const hash = linkTo(id);
    assert.equal(kidsRoute(hash, "1"), id);
    assert.equal(kidsRoute(hash, "2"), undefined);
    assert.equal(gameRoute(hash), null);
  }
  for (const hash of [
    "#kids/",
    "",
    "#kids/constructor",
    "#kids/letters?url=x",
    "#kids/game/nightshift",
    "#game/letter-isles",
  ]) {
    assert.equal(kidsRoute(hash, "1"), undefined);
  }
  assert.equal(gameRoute("#game/letter-isles")?.id, "letter-isles");
  assert.equal(kidsRoute("#kids", "23"), undefined);
  assert.equal(kidsRoute("#kids", undefined), undefined);
});

test("crossing a gate fires once and returns to a safe spawn on both sides", () => {
  const instance = new KidsSession();
  const trips: Door[] = [];
  instance.open = (id) => trips.push(id);
  assert.equal(doorAt(spawn), undefined);
  for (const id of doorIds) {
    const [x, z] = doors[id];
    assert.ok(Math.hypot(x, z) < 10);
    assert.equal(doorAt([x, 1.25, z]), id);
    assert.equal(doorAt([x, -1, z]), undefined);
    const pose = { position: [x, 1.25, z] as [number, number, number], rotationY: 0 };
    instance.arrive();
    assert.deepEqual(instance.position, spawn);
    instance.showMenu(true);
    instance.move(pose);
    assert.equal(trips.length, 0);
    instance.showMenu(false);
    instance.move(pose);
    instance.move(pose);
    assert.deepEqual(trips.splice(0), [id]);
  }
  assert.equal(linkTo("hall"), "");
  assert.deepEqual(locateGate(approach("Kids").spawn), { near: "Kids", enter: null });
});
