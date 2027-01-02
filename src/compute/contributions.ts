// Levels depend only on the lifetime server balance, including undated work.
export const thresholds = [0, 1, 10, 50, 250, 1000] as const;

export function contribution(total: number) {
  const idx = thresholds.findIndex((min) => min > total);
  const level = idx === -1 ? thresholds.length : idx;
  const floor = thresholds[level - 1];
  const next = thresholds[level];
  return { level, floor, next, remaining: next === undefined ? 0 : next - total };
}

export type Day = { date: string; points: number };
export type History = { through: string; since: string; undated: number; days: Day[] };
export type Ranked = { username: string; rank: number; total: number; me: boolean };
export type Ranking = {
  listed: boolean;
  username: string | null;
  rank: number | null;
  participants: number;
  entries: Ranked[];
};
const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const dayMs = 86400000;
export function offset(date: string, days: number) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    offset(value, 0) === value
  );
}

function check(condition: boolean) {
  if (!condition) throw new Error("Unrecognized contribution data");
}

export function readHistory(data: History, before?: string) {
  const { through, since, undated, days } = data;
  check(
    validDate(through) &&
      validDate(since) &&
      since <= through &&
      (!before || offset(through, 1) === before) &&
      count(undated) &&
      Array.isArray(days) &&
      days.length <= 30,
  );
  const first = offset(through, -29);
  const unique = new Set<string>();
  for (const { date, points } of days) {
    check(
      validDate(date) &&
        date >= first &&
        date >= since &&
        date <= through &&
        !unique.has(date) &&
        count(points) &&
        points > 0,
    );
    unique.add(date);
  }
  return data;
}

// Dates before tracking began are unknown. Gaps within the tracked period
// have zero credits. The UTC date comes from the service, not the browser.
export function calendar(data: History, span: 7 | 30) {
  const byDay = new Map(data.days.map(({ date, points }) => [date, points]));
  const days = Array.from({ length: span }, (_, i) => {
    const date = offset(data.through, i + 1 - span);
    return { date, points: byDay.get(date) ?? 0 };
  }).filter((day) => day.date >= data.since);
  return {
    days,
    more: days[0].date > data.since,
    sum: days.reduce((sum, day) => sum + day.points, 0),
    peak: Math.max(1, ...days.map((day) => day.points)),
  };
}

export function readRanking(data: Ranking) {
  const { listed, username, rank, participants, entries } = data;
  const name = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{2,30}$/.test(s);
  check(
    typeof listed === "boolean" &&
      (username === null || name(username)) &&
      count(participants) &&
      (listed ? count(rank) && rank >= 1 && rank <= participants : rank === null) &&
      Array.isArray(entries) &&
      entries.length === Math.min(participants, 100),
  );
  let found = false;
  entries.forEach((entry, i) => {
    const prev = entries[i - 1];
    check(
      name(entry.username) &&
        count(entry.total) &&
        entry.total > 0 &&
        typeof entry.me === "boolean" &&
        (!prev || prev.total >= entry.total) &&
        entry.rank === (prev?.total === entry.total ? prev.rank : i + 1),
    );
    if (entry.me) {
      check(listed && !found && rank === entry.rank && entry.username === username);
      found = true;
    }
  });
  return data;
}
