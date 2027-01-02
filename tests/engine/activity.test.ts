import assert from "node:assert/strict";
import { test } from "node:test";
import { activitySummary, type ActivityBucket } from "../../src/analytics/dashboard/activity";

const quiet: ActivityBucket = {
  firstAt: 8000, created: 0, viaFriend: 0, saves: 0, firstSaves: 0, conflicts: 0, failures: 0,
  arrivals: 0, friendArrivals: 0, friends: 0, invitations: 0, accepted: 0,
};

test("unknown island history differs from measured hours with no events", () => {
  assert.equal(activitySummary({}), undefined);
  assert.equal(activitySummary({ 1: {} }), undefined);
  assert.deepEqual(activitySummary({ 1: {}, 2: { activity: quiet } }), { ...quiet, measured: 1 });
});

test("island totals use the first measured instant and keep counts separate across hour boundaries", () => {
  const a = { ...quiet, created: 1, viaFriend: 1, saves: 3, firstSaves: 1, arrivals: 2, invitations: 1 };
  const b = { ...quiet, firstAt: 10801, saves: 1, arrivals: 1, friendArrivals: 1, conflicts: 2, accepted: 2 };
  assert.deepEqual(activitySummary({ 1: {}, 3: { activity: b }, 2: { activity: a } }), {
    ...a, saves: 4, arrivals: 3, friendArrivals: 1, conflicts: 2, accepted: 2, measured: 2,
  });
  assert.equal(a.saves, 3);
});
