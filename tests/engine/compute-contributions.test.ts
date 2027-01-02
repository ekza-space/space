import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calendar,
  contribution,
  offset,
  readHistory,
  readRanking,
  thresholds,
  type Ranking,
} from "../../src/compute/contributions";

test("the first confirmed point unlocks Pilot, levels use exact lifetime thresholds", () => {
  assert.deepEqual(thresholds, [0, 1, 10, 50, 250, 1000]);
  for (const [i, min] of thresholds.entries()) {
    if (i) {
      assert.equal(contribution(min - 1).level, i);
      assert.equal(contribution(min - 1).remaining, 1);
    }
    assert.equal(contribution(min).level, i + 1);
    assert.equal(contribution(min).floor, min);
  }
  assert.equal(contribution(2).remaining, 8);
  assert.equal(contribution(738).remaining, 262);
  assert.deepEqual(contribution(150000), { level: 6, floor: 1000, next: undefined, remaining: 0 });
});

const page = {
  through: "2028-03-02",
  since: "2027-01-02",
  undated: 2,
  days: [
    { date: "2028-02-02", points: 55 },
    { date: "2028-02-29", points: 3 },
    { date: "2028-03-02", points: 7 },
  ],
};
test("credit days are strictly UTC, fill tracked gaps and keep undated points out of charts", () => {
  const history = readHistory(page);
  const week = calendar(history, 7);
  assert.deepEqual(
    week.days.map((d) => d.points),
    [0, 0, 0, 0, 3, 0, 7],
  );
  assert.equal(week.sum, 10);
  assert.equal(week.peak, 7);
  const month = calendar(history, 30);
  assert.equal(month.sum, 65);
  assert.equal(month.days[0].date, "2028-02-02");
  assert.ok(month.more);
  const before = month.days[0].date;
  const previous = calendar(readHistory({ ...page, through: "2028-02-01", days: [] }, before), 30);
  assert.equal(offset(previous.days[29].date, 1), before);
  assert.equal(previous.peak, 1);
  assert.equal(previous.sum, 0);
  assert.equal(offset("2028-01-01", -1), "2027-12-31");
});

test("do not invent credit dates for migrated work or dates before tracking", () => {
  const result = calendar(readHistory({ ...page, since: page.through, days: [] }), 7);
  assert.deepEqual(result.days, [{ date: page.through, points: 0 }]);
  assert.ok(!result.more);
  for (const dates of [
    [{ date: "2028-02-31", points: 1 }],
    [{ date: "2028-02-01", points: 1 }],
    [{ date: "2028-03-03", points: 1 }],
    [{ date: page.through, points: -1 }],
    [page.days[0], page.days[0]],
  ])
    assert.throws(() => readHistory({ ...page, days: dates }));
  assert.throws(() => readHistory(page, "2028-03-04"));
  assert.throws(() => readHistory({ ...page, undated: -1 }));
});

test("validate competition ranks and treat an undisclosed position separately from top 100", () => {
  const board: Ranking = {
    listed: false,
    username: "Pilot",
    rank: null,
    participants: 3,
    entries: [
      { rank: 1, username: "Alpha", total: 9, me: false },
      { rank: 1, username: "Beta", total: 9, me: false },
      { rank: 3, username: "Delta", total: 6, me: false },
    ],
  };
  assert.deepEqual(readRanking(board), board);
  assert.throws(() => readRanking({ ...board, entries: board.entries.map((r, i) => ({ ...r, rank: i + 1 })) }));
  assert.throws(() => readRanking({ ...board, entries: board.entries.map((r) => ({ ...r, me: true })) }));
  assert.throws(() => readRanking({ ...board, username: "personal@example.com" }));
  assert.throws(() => readRanking({ ...board, listed: true, rank: 0 }));
  const long = {
    ...board,
    participants: 119,
    rank: 115,
    listed: true,
    entries: Array.from({ length: 100 }, (_, i) => ({
      username: "user" + i,
      me: false,
      total: 200 - i,
      rank: i + 1,
    })),
  };
  assert.equal(readRanking(long).rank, 115);
});
