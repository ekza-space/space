import { test } from "node:test";
import assert from "node:assert/strict";
import { HallSession } from "../../src/features/portal-hall/navigation";
import { clearOfDisplay, readStyle, scenery, seasonFor, stableZ } from "../../src/features/portal-hall/season";

test("each Christmas window opens simultaneously across devices", () => {
  for (const [date, expected] of [
    ["2026-12-14T23:59:59Z", "meadow"],
    ["2026-12-15T00:00:00Z", "festive-meadow"],
    ["2026-12-24T00:00:00Z", "christmas"],
    ["2026-12-26T23:59:59Z", "christmas"],
    ["2026-12-27T00:00:00Z", "festive-meadow"],
    ["2027-01-01T04:30:00+05:00", "festive-meadow"],
    ["2027-01-05T23:59:59+03:00", "festive-meadow"],
    ["2027-01-06T00:00:00+03:00", "christmas"],
    ["2027-01-06T00:00:00Z", "christmas"],
    ["2027-01-08T23:59:59+03:00", "christmas"],
    ["2027-01-09T00:00:00+03:00", "festive-meadow"],
    ["2027-01-09T00:00:00Z", "festive-meadow"],
    ["2027-01-14T23:59:59Z", "festive-meadow"],
    ["2027-01-15T00:00:00Z", "meadow"],
    ["2028-07-14T12:00:00Z", "meadow"],
  ]) assert.equal(seasonFor("auto", new Date(date)), expected, date);
});

test("the holiday meadow keeps the summer daylight and the winter fir footprint", () => {
  const january = new Date("2027-01-02T00:00:00Z");
  const automatic = scenery[seasonFor("auto", january)];
  assert.equal(automatic.display, "fir");
  assert.equal(automatic.tourLight, scenery.meadow.tourLight);
  assert.equal(automatic.ground, "drifts");
  assert.deepEqual(scenery[seasonFor("new-year", january)], {
    ground: "snow", display: "fir", tourLight: "night",
  });
  assert.equal(scenery[seasonFor("meadow", january)].display, "none");
  assert.equal(clearOfDisplay("festive-meadow", 0, 0), false);
  assert.equal(clearOfDisplay("festive-meadow", 5, 0), true);
});

test("rollover keeps the current map, camera, position and manual light settings", () => {
  const hall = new HallSession();
  hall.move([1, 1, 8]);
  hall.setStyle("auto", false);
  hall.setLightMode("night");
  hall.map(true);
  hall.camera();
  hall.refreshSeason(new Date("2026-12-31T00:00:00Z"));
  const before = hall.snapshot();
  assert.equal(before.season, "festive-meadow");
  const next = new Date("2027-01-07T00:00:00Z");
  hall.refreshSeason(next);
  assert.deepEqual(hall.snapshot(), { ...before, season: "christmas" });
  assert.deepEqual(hall.position, [1, 1, 8]);
  const same = hall.snapshot();
  hall.refreshSeason(next);
  assert.equal(hall.snapshot(), same);
  hall.setStyle("meadow");
  hall.refreshSeason(next);
  assert.equal(hall.snapshot().season, "meadow");
});

test("theme and snowfall survive reload locally, tolerate bad storage and stay independent of lighting", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const entries = new Map<string, string>();
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: { getItem: entries.get.bind(entries), setItem: entries.set.bind(entries) },
    });
    const first = new HallSession(), other = new HallSession();
    for (const style of ["meadow", "new-year", "festive-meadow"] as const) {
      first.setStyle(style, false);
      assert.equal(new HallSession().snapshot().season, style);
      assert.equal(new HallSession().snapshot().snow, false);
    }
    first.setStyle("christmas", false);
    first.setLightMode("day");
    const reload = new HallSession().snapshot();
    assert.equal(reload.season, "christmas");
    assert.equal(reload.snow, false);
    assert.equal(reload.lightMode, "day");
    assert.equal(other.snapshot().style, "auto");
    assert.equal(other.snapshot().snow, true);
    for (const item of ["invalid", '{"style":"oops","snow":0}']) {
      Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => item } });
      assert.equal(readStyle().style, "auto");
      assert.equal(readStyle().snow, true);
    }
    Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("disabled"); } });
    const guest = new HallSession();
    guest.setStyle("new-year", false);
    assert.equal(guest.snapshot().season, "new-year");
    assert.equal(guest.snapshot().snow, false);
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("wait to enable solid scenery while someone is standing inside the new display", () => {
  assert.equal(clearOfDisplay("new-year", 0, 0), false);
  assert.equal(clearOfDisplay("christmas", 0, stableZ), false);
  assert.equal(clearOfDisplay("christmas", 2.5, stableZ + 1.3), false);
  assert.equal(clearOfDisplay("christmas", 0, 6), true);
  assert.equal(clearOfDisplay("new-year", 5, 0), true);
});
