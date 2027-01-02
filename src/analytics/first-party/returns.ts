// Two UTC day numbers local to this origin. Never send dates, a user key or a
// browser ID. A lost packet is preferable to an offline queue of visits.
export const daysKey = "ekza.analytics.days";
type Dates = Pick<Storage, "getItem" | "setItem">;

export function observeDay(store: Dates, now: number): "first" | "back" | "d1" | "d7" | undefined {
  try {
    const day = Math.floor(now / 86_400_000);
    const raw = store.getItem(daysKey);
    const [first, last] = (raw ?? "").split(",").map(Number);
    const valid = !!raw && Number.isSafeInteger(first) && Number.isSafeInteger(last) &&
      first > 0 && last >= first && last <= day;
    if (valid && last === day) return;
    store.setItem(daysKey, [valid ? first : day, day].join(","));
    if (!valid) return "first";
    if (day - first === 1) return "d1";
    if (day - first === 7) return "d7";
    return "back";
  } catch {
    return;
  }
}

export function privateCourse(hash: string) {
  // All current and future catalog courses use #kids/app/<slug>. Cover the
  // legacy direct links too, without importing the games in the main bundle.
  return hash.startsWith("#kids") ||
    /^#game\/(letter-isles|counting-islands|memory-islands|pattern-islands)(?:$|[/?=])/.test(hash);
}
