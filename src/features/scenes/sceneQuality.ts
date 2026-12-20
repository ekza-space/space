export type Quality = "low" | "balanced" | "high";
const tiers: Quality[] = ["low", "balanced", "high"];
const profiles = {
  low: { dpr: 1, grass: 0.25, stars: 10_000 },
  balanced: { dpr: 1.35, grass: 0.6, stars: 35_000 },
  high: { dpr: 2, grass: 1, stars: 100_000 },
};

export function readQualityOptions(search: string) {
  const params = new URLSearchParams(search);
  const stats = params.get("stats") === "1";
  return {
    stats,
    locked: stats ? tiers.find((tier) => params.get("quality") === tier) : undefined,
    noGrass: stats && params.get("grass") === "0",
    noStars: stats && params.get("stars") === "0",
    dprOne: stats && params.get("dpr") === "1",
  };
}

export function renderBudget(
  tier: Quality,
  grassLimit: number,
  options: ReturnType<typeof readQualityOptions>
) {
  const profile = profiles[tier];
  const capacity = Number.isFinite(grassLimit) ? Math.max(0, Math.floor(grassLimit)) : 0;
  return {
    dpr: options.dprOne ? 1 : profile.dpr,
    grass: options.noGrass ? 0 : Math.floor(capacity * profile.grass),
    stars: options.noStars ? 0 : profile.stars,
  };
}

export type FrameReport = { p50: number; p95: number; pauses: number };

// Intervals are measured on the render loop, independently of the physics timestep.
export class FrameSampler {
  private last?: number;
  private elapsed = 0;
  private intervals: number[] = [];
  private pauses = 0;

  reset() {
    this.last = undefined;
    this.elapsed = 0;
    this.intervals.length = 0;
  }

  sample(now: number): FrameReport | undefined {
    const last = this.last;
    this.last = now;
    if (last === undefined || now <= last) return;

    const delta = now - last;
    if (delta > 100) this.pauses++;
    this.intervals.push(delta);
    this.elapsed += delta;
    if (this.elapsed < 2000) return;

    this.intervals.sort((a, b) => a - b);
    const percentile = (fraction: number) =>
      this.intervals[Math.ceil(this.intervals.length * fraction) - 1];
    const report = { p50: percentile(0.5), p95: percentile(0.95), pauses: this.pauses };
    this.intervals.length = 0;
    this.elapsed = 0;
    return report;
  }
}

export class AdaptiveQuality {
  private slow = 0;
  private fast = 0;
  private ceiling = tiers.length - 1;
  private trial = 0;

  constructor(public tier: Quality) {}

  resetWindow() {
    this.slow = 0;
    this.fast = 0;
  }

  // A downgrade needs 4s of poor performance. Recovery needs 12s of headroom.
  // A failed promotion caps this scene for the rest of the session.
  observe(p95: number): Quality {
    this.slow = p95 > 38 ? this.slow + 1 : 0;
    this.fast = p95 < 20 ? this.fast + 1 : 0;
    const index = tiers.indexOf(this.tier);
    if (this.slow >= 2 && index > 0) {
      if (this.trial > 0) this.ceiling = index - 1;
      this.trial = 0;
      this.tier = tiers[index - 1];
      this.resetWindow();
    } else if (this.fast >= 6 && index < this.ceiling) {
      this.tier = tiers[index + 1];
      this.trial = 5;
      this.resetWindow();
    } else if (this.trial > 0) {
      this.trial--;
    }
    return this.tier;
  }
}
