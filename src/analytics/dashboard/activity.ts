// The inventory is a point-in-time database snapshot. Never add it to the
// changes in the selected window or project it into hours before collection.
export type Inventory = { created: number; saved: number; saves: number; friendships: number };

const counters = [
  "created", "viaFriend", "saves", "firstSaves", "conflicts", "failures",
  "arrivals", "friendArrivals", "friends", "invitations", "accepted",
] as const;

export type ActivityBucket = { firstAt: number } & Record<(typeof counters)[number], number>;

export function activitySummary(hours: Record<string, { activity?: ActivityBucket }>) {
  let total: ActivityBucket | undefined;
  let measured = 0;
  for (const { activity } of Object.values(hours)) {
    if (!activity?.firstAt) continue;
    measured++;
    if (!total) {
      total = { ...activity };
      continue;
    }
    total.firstAt = Math.min(total.firstAt, activity.firstAt);
    for (const key of counters) total[key] += activity[key];
  }
  return total && { ...total, measured };
}
