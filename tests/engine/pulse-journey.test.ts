import assert from "node:assert/strict";
import { test } from "node:test";
import { journeySummary, retention, type Cohort, type Product } from "../../src/analytics/dashboard/journey";

const zero: Product = {
  open: 0, depart: 0, arrive: 0, ready: 0, minute: 0, tour: 0, classic: 0, first: 0, back: 0,
  d1: 0, d7: 0, starts: 0, playable: 0, errors: 0, boot_ms: 0, slow: 0,
};

test("a missing collection window is distinct from a quiet hour or direct launch", () => {
  assert.equal(journeySummary({ 1: {} }), undefined);
  const stats = journeySummary({ 1: {}, 2: { product: { ...zero, starts: 1, errors: 1 } } })!;
  assert.equal(stats.observed, 1);
  assert.equal(stats.errors, 1);
  assert.equal(stats.averageMs, undefined);
  assert.equal(stats.slowShare, undefined);
  assert.ok(stats.steps.every(s => s.retained === undefined && s.loss === undefined));
});

test("ordered steps use landing share and previous-step losses without adding overlapping views", () => {
  const a = { ...zero, open: 6, tour: 5, classic: 3, depart: 4, arrive: 3, ready: 3, minute: 1 };
  const b = { ...zero, open: 4, depart: 2, arrive: 1 };
  const stats = journeySummary({ 1: { product: a }, 3: { product: b } })!;
  assert.equal(stats.open, 10);
  assert.equal(stats.tour, 5);
  assert.equal(stats.classic, 3);
  assert.deepEqual(stats.steps.map(s => s.retained), [100, 60, 40, 30, 10]);
  assert.deepEqual(stats.steps.map(s => s.lost), [undefined, 4, 2, 1, 2]);
  assert.equal(stats.steps[3].loss, 25);
  assert.equal(stats.largestLoss, 4);
  const blocked = journeySummary({ 1: { product: { ...zero, open: 4 } } })!;
  assert.deepEqual(blocked.steps.map(s => s.loss), [undefined, 100, undefined, undefined, undefined]);
});

test("average launch time and slow share use playable launches across hours", () => {
  const a = { ...zero, starts: 5, playable: 3, errors: 1, boot_ms: 6000, first: 2, back: 1, d1: 1 };
  const b = { ...zero, starts: 1, playable: 1, slow: 1, boot_ms: 14000, back: 1, d7: 1 };
  const stats = journeySummary({ 1: { product: a }, 2: { product: b } })!;
  assert.equal(stats.averageMs, 5000);
  assert.equal(stats.slowShare, 25);
  assert.equal(stats.first, 2);
  assert.equal(stats.back, 2);
});

test("retention weights first visits and includes only observed follow-ups for that day", () => {
  const rows: Cohort[] = [
    { day: 1, first: 10, d1: 5, d7: 0 },
    { day: 4, first: 90, d1: 5, d7: null },
    { day: 6, first: 30, d1: null, d7: null },
  ];
  assert.deepEqual(retention(rows, "d1"), { first: 100, returned: 10, days: 2, percent: 10 });
  assert.deepEqual(retention(rows, "d7"), { first: 10, returned: 0, days: 1, percent: 0 });
  assert.equal(retention(rows.slice(1), "d7").percent, undefined);
  assert.equal(retention([], "d1").percent, undefined);
});
