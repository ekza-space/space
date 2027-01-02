import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSummary, type ComputeBucket } from "../../src/analytics/dashboard/compute";

function report(...buckets: ComputeBucket[]) {
  return computeSummary({
    now: 100,
    hours: Object.fromEntries(buckets.map((compute, i) => [i, { compute }])),
  });
}

test("GPU averages weight samples and keep a fresh zero, stale reading and absent hardware distinct", () => {
  const newest = { gpu: { samples: 1, sum: 0, peak: 0, last: 0, at: 99 } };
  const earlier = { gpu: { samples: 9, sum: 800, peak: 100, last: 80, at: 70 } };
  assert.deepEqual(report(newest, {}, earlier).gpu, {
    mean: 80,
    peak: 100,
    samples: 10,
    last: 0,
    at: 99,
    stale: false,
  });
  assert.equal(report(earlier).gpu?.stale, true);
  assert.equal(computeSummary({ now: 100, hours: { "0": {} } }).gpu, undefined);
});

test("slot occupancy is weighted by available capacity and never inferred as device utilization", () => {
  const idle = {
    relay: { at: 100, busy: 0, slots: 0, waiting: 0, peak_waiting: 0, slot_samples: 0, busy_samples: 0 },
  };
  const active = {
    relay: { at: 20, busy: 1, slots: 2, waiting: 2, peak_waiting: 8, slot_samples: 3, busy_samples: 2 },
  };
  const more = { relay: { ...active.relay, slot_samples: 5, busy_samples: 0 } };
  const result = report(active, more, idle);
  assert.equal(result.gpu, undefined);
  assert.deepEqual(result.relay, {
    mean: 25,
    peakWaiting: 8,
    busy: 0,
    slots: 0,
    waiting: 0,
    at: 100,
    stale: false,
  });
  assert.equal(report(active).relay?.stale, true);
  assert.equal(report(idle).relay?.mean, undefined);
});

test("p50/p95 use pooled observations, keeping unavailable and overflow separate", () => {
  const tutor = Array(26).fill(0);
  tutor[25] = 1;
  const fast = { guide: { kepos: 15, other: 3, unavailable: 200, latency: [18] } };
  const slow = { guide: { kepos: 2, other: 0, unavailable: 1, latency: [0, 1, 0, 0, 0, 0, 1] } };
  const result = report(fast, slow, { tutor });
  assert.deepEqual(result.guide, { total: 20, kepos: 17, other: 3, unavailable: 201, p50: 25, p95: 50 });
  assert.deepEqual(result.tutor, { total: 1, p50: Infinity, p95: Infinity });
  assert.equal(report(slow).guide.p95, 1000);
  assert.equal(report().guide.p50, undefined);
});
