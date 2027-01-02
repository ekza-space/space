export type Total = { entries: number; ms: number };
type Bucket = {
  product?: import("./journey").Product;
  activity?: import("./activity").ActivityBucket;
  compute?: import("./compute").ComputeBucket;
  sessions: number;
  engaged: number;
  session_ms: number;
  peak: number;
  worlds: Record<string, Total>;
  routes: Record<string, number>;
  devices: Record<string, number>;
  languages: Record<string, number>;
  lengths: number[];
};
export type Report = {
  cohorts?: import("./journey").Cohort[];
  inventory?: import("./activity").Inventory;
  education?: {
    topic: string;
    asked: number;
    answered: number;
    shared: number;
    flagged: number;
    tokens: number;
  }[];
  now: number;
  uptime: number;
  latest: number;
  storage: boolean;
  online: Record<string, number>;
  hours: Record<string, Bucket>;
};

function add(target: Record<string, number>, values: Record<string, number>) {
  for (const [k, v] of Object.entries(values)) target[k] = (target[k] || 0) + v;
}

export function summary(data: Report, hours: number) {
  const end = Math.floor(data.now / 3600);
  const worlds: Record<string, Total> = {};
  const languages: Record<string, number> = {};
  const devices: Record<string, number> = {};
  const routes: Record<string, number> = {};
  const lengths = [0, 0, 0, 0];
  let sessions = 0,
    entered = 0,
    engaged = 0,
    sessionMs = 0,
    activeMs = 0,
    peak = 0;
  // Longer windows show consecutive 24-hour intervals aligned to the latest hour.
  const stride = hours === 24 ? 1 : 24;
  const points = Array.from({ length: hours / stride }, (_, i) => ({
    time: (end - hours + 1 + stride * i) * 3600000,
    sessions: 0,
    entries: 0,
    minutes: 0,
    peak: 0,
  }));
  for (let i = 0; i < hours; i++) {
    const row = data.hours[end - hours + 1 + i];
    if (!row) continue;
    const point = points[Math.floor(i / stride)];
    sessions += row.sessions;
    point.sessions += row.sessions;
    engaged += row.engaged;
    sessionMs += row.session_ms;
    peak = Math.max(peak, row.peak);
    point.peak = Math.max(point.peak, row.peak);
    add(devices, row.devices);
    add(languages, row.languages);
    add(routes, row.routes);
    row.lengths.forEach((v, j) => (lengths[j] += v));
    for (const [id, world] of Object.entries(row.worlds)) {
      const total = (worlds[id] ??= { entries: 0, ms: 0 });
      total.entries += world.entries;
      total.ms += world.ms;
      entered += world.entries;
      point.entries += world.entries;
      activeMs += world.ms;
      point.minutes += world.ms / 60000;
    }
  }
  const live = Object.entries(data.online)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  return {
    worlds,
    languages,
    devices,
    lengths,
    points,
    live,
    sessions,
    entered,
    engaged,
    activeMs,
    peak,
    flows: Object.entries(routes).sort((a, b) => b[1] - a[1]),
    average: sessions ? sessionMs / sessions : 0,
    online: live.reduce((acc, [, n]) => acc + n, 0),
  };
}
