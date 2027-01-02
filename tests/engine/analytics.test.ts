import { summary, type Report } from "../../src/analytics/dashboard/data";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SessionClock, worldFor, type Sample } from "../../src/analytics/first-party/session";

describe("anonymous session tracking", () => {
  it("only emits catalog names for rooms and shared content", () => {
    const route = (hash: string) => worldFor("/space/1", hash);
    for (const zone of ["piano", "academy", "club", "chess", "duel", "radar"])
      assert.equal(route("#" + zone), zone);
    assert.equal(route("#game=dash"), "dash");
    assert.equal(route("#game=private"), "hall");
    for (const old of ["#game=vault", "#game=bloom", "#run=ice", "#run=sunset"]) assert.equal(route(old), "hall");
    assert.equal(route("#world=1.mySecret"), "world");
    assert.equal(route("#trail=note"), "build");
    assert.equal(route("#planet=42"), "planet");
    assert.equal(worldFor("/space/368571", "#private"), "room");
    assert.equal(route("#world=3"), "sandbox");
    assert.equal(route("#museum=0123456789abcdef"), "museum");
    assert.equal(route("#museum=game-46"), "museum");
    assert.equal(route("#unknown"), "hall");
  });

  it("sends cumulative visible time and stops on idle or page hide", () => {
    const log: Sample[] = [];
    let n = 0;
    const c = new SessionClock(
      () => String(++n),
      (sample) => log.push(sample),
    );
    c.update(0, "hall", false, "navigate");
    assert.equal(log.length, 0);
    c.update(10, "hall", true, "resume");
    c.update(10, "hall", true, "navigate");
    c.update(6010, "chess", true, "navigate");
    c.update(9010, "chess", false, "tick");
    c.update(50010, "chess", false, "tick");
    c.update(81010, "chess", true, "resume");
    c.update(101010, "chess", true, "tick");
    c.update(207010, "chess", true, "tick");
    c.update(240010, "chess", true, "tick");
    assert.deepEqual(
      log.map((s) => [s.elapsed, s.active]),
      [
        [0, true],
        [6000, true],
        [9000, false],
        [9000, true],
        [29000, true],
        [129000, false],
      ],
    );
    c.update(2200000, "chess", true, "input");
    assert.deepEqual(log[6], { id: "2", seq: 1, elapsed: 0, active: true, world: "chess" });
  });
});

describe("pulse report", () => {
  it("uses UTC windows, zero-fills gaps and keeps cohort duration separate from world time", () => {
    const hour = {
      sessions: 2,
      engaged: 1,
      session_ms: 42000,
      peak: 2,
      devices: { mobile: 2 },
      languages: { en: 1, zh: 1 },
      lengths: [2, 0, 0, 0],
      routes: { "hall:duel": 1 },
      worlds: { hall: { entries: 2, ms: 18000 }, duel: { entries: 1, ms: 14000 } },
    };
    const report: Report = {
      now: 750 * 3600 + 5,
      latest: 0,
      storage: true,
      uptime: 123,
      online: { duel: 1, hall: 0 },
      hours: { 726: hour, 727: hour, 750: hour },
    };
    const day = summary(report, 24);
    assert.equal(day.sessions, 4);
    assert.equal(day.average, 21000);
    assert.equal(day.activeMs, 64000);
    assert.equal(day.peak, 2);
    assert.equal(day.entered, 6);
    assert.equal(day.online, 1);
    assert.equal(day.points[1].sessions, 0);
    assert.equal(day.worlds.hall.ms, 36000);
    assert.deepEqual(day.flows, [["hall:duel", 2]]);
    assert.equal(summary(report, 168).points.length, 7);
    assert.equal(summary(report, 720).sessions, 6);
    assert.equal(summary({ ...report, hours: {} }, 24).average, 0);
  });
});

import { daysKey, observeDay, privateCourse } from "../../src/analytics/first-party/returns";
describe("private daily counts", () => {
  it("only keeps UTC dates and emits one class per active day", () => {
    const values = new Map<string, string>();
    const store = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    const result = [10,10,11,11,15,17,18].map(d => observeDay(store, d * 86400000));
    assert.deepEqual(result, ["first", undefined, "d1", undefined, "back", "d7", "back"]);
    assert.deepEqual([...values], [[daysKey, "10,18"]]);
    assert.equal(observeDay({...store, setItem() { throw new Error("disabled"); }}, 21 * 86400000), undefined);
  });

  it("excludes the kids hub and courses, keeping public games separate", () => {
    for (const hash of ["#kids", "#kids/app/example", "#kids/math", "#game/counting-islands"])
      assert.ok(privateCourse(hash));
    assert.ok(!privateCourse("#game/nightshift"));
  });

  it("reports scene readiness before the next heartbeat without increasing active time", () => {
    const log: Sample[] = [];
    const clock = new SessionClock(() => "a", sample => log.push(sample));
    clock.update(0, "hall", true, "navigate");
    clock.update(500, "hall", true, "scene");
    assert.deepEqual(log.map(s => s.elapsed), [0,500]);
  });
});
