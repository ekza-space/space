type Gpu = { samples: number; sum: number; peak: number; last: number; at: number };
type Relay = {
  slots: number;
  busy: number;
  waiting: number;
  at: number;
  peak_waiting: number;
  slot_samples: number;
  busy_samples: number;
};
export type ComputeBucket = {
  gpu?: Gpu;
  relay?: Relay;
  guide?: { kepos: number; other: number; unavailable: number; latency: number[] };
  tutor?: number[];
};

// These are inclusive upper bounds, shared with server src/pulse/compute.rs.
// Merge counts across all hours before looking up nearest-rank percentiles.
const bounds = [
  25, 50, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 12500, 15000, 20000, 25000,
  30000, 45000, 60000, 90000, 120000, 180000, 300000,
];

function latency(rows: number[][]) {
  const bins = Array<number>(bounds.length + 1).fill(0);
  for (const row of rows) {
    for (let i = 0; i < bins.length; i++) bins[i] += row[i] ?? 0;
  }
  const total = bins.reduce((sum, n) => sum + n, 0);
  function percentile(rank: number) {
    if (!total) return;
    let left = Math.ceil((total * rank) / 100);
    for (const [i, count] of bins.entries()) {
      left -= count;
      if (left <= 0) return bounds[i] ?? Infinity;
    }
  }
  return { total, p50: percentile(50), p95: percentile(95) };
}

export function computeSummary(report: { now: number; hours: Record<string, { compute?: ComputeBucket }> }) {
  // The protected report contains exactly the selected hours. Older hours
  // may have no metrics. No reading and a real idle reading must stay distinct.
  let gpu: Gpu | undefined;
  let relay: Relay | undefined;
  let samples = 0,
    sum = 0,
    peak = 0,
    peakWaiting = 0,
    slots = 0,
    busy = 0;
  let kepos = 0,
    other = 0,
    unavailable = 0;
  const guideRows: number[][] = [],
    tutorRows: number[][] = [];
  for (const { compute } of Object.values(report.hours)) {
    if (compute?.gpu?.samples) {
      const row = compute.gpu;
      samples += row.samples;
      sum += row.sum;
      peak = Math.max(peak, row.peak);
      if (!gpu || row.at > gpu.at) gpu = row;
    }
    if (compute?.relay) {
      const row = compute.relay;
      slots += row.slot_samples;
      busy += row.busy_samples;
      peakWaiting = Math.max(peakWaiting, row.peak_waiting);
      if (!relay || row.at > relay.at) relay = row;
    }
    if (compute?.guide) {
      kepos += compute.guide.kepos;
      other += compute.guide.other;
      unavailable += compute.guide.unavailable;
      guideRows.push(compute.guide.latency);
    }
    if (compute?.tutor) tutorRows.push(compute.tutor);
  }
  // The worker samples every 5 s, the education pool about once a second.
  const stale = (at: number) => at > report.now || report.now - at > 20;
  return {
    gpu: gpu && { mean: sum / samples, peak, samples, last: gpu.last, at: gpu.at, stale: stale(gpu.at) },
    relay: relay && {
      mean: slots > 0 ? (busy * 100) / slots : undefined,
      peakWaiting,
      busy: relay.busy,
      slots: relay.slots,
      waiting: relay.waiting,
      at: relay.at,
      stale: stale(relay.at),
    },
    guide: { ...latency(guideRows), kepos, other, unavailable },
    tutor: latency(tutorRows),
  };
}
