// The server attributes every funnel step to the hour of its landing visit.
// Browser-day classes and launch events include direct visits to Space too.
const stages = ["open", "depart", "arrive", "ready", "minute"] as const;
const counters = [
  ...stages, "tour", "classic", "first", "back", "d1", "d7",
  "starts", "playable", "errors", "boot_ms", "slow",
] as const;
export type Product = Record<(typeof counters)[number], number>;
export type Cohort = { day: number; first: number; d1: number | null; d7: number | null };

export function share(count: number, base: number) {
  return base > 0 ? (count * 100) / base : undefined;
}

export function journeySummary(hours: Record<string, { product?: Product }>) {
  const sums = Object.fromEntries(counters.map(key => [key, 0])) as Product;
  let observed = 0;
  for (const { product } of Object.values(hours)) {
    if (!product) continue;
    observed++;
    for (const key of counters) sums[key] += product[key] ?? 0;
  }
  if (!observed) return;
  const steps = stages.map((key, index) => {
    const count = sums[key];
    const previous = index ? sums[stages[index - 1]] : 0;
    const lost = previous ? previous - count : undefined;
    return { key, count, retained: share(count, sums.open), lost, loss: share(previous - count, previous) };
  });
  return {
    ...sums,
    steps,
    observed,
    largestLoss: Math.max(...steps.map(step => step.lost ?? 0)),
    averageMs: sums.playable ? sums.boot_ms / sums.playable : undefined,
    slowShare: share(sums.slow, sums.playable),
  };
}

// The complete UTC days come from the full server history, independent of
// the dashboard period. A missing follow-up is not an observed zero.
export function retention(rows: Cohort[], key: "d1" | "d7") {
  let first = 0, returned = 0, days = 0;
  for (const row of rows) {
    const n = row[key];
    if (n == null || !row.first) continue;
    first += row.first;
    returned += n;
    days++;
  }
  return { first, returned, days, percent: share(returned, first) };
}
