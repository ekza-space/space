export type Blitz = "3+2" | "5+0";
export type Reading = { mode: Blitz; ms: [number, number] };
export type Clock = Reading & { start?: number };

export function localClock(mode: Blitz, start: number): Clock {
  const ms = mode === "3+2" ? 180000 : 300000;
  return { mode, ms: [ms, ms], start };
}

export function remaining(clock: Clock, ply: number, now: number): [number, number] {
  const times: [number, number] = [...clock.ms];
  const turn = ply % 2;
  if (clock.start != null) times[turn] = Math.max(0, times[turn] - Math.max(0, now - clock.start));
  return times;
}

export function moved(clock: Clock, ply: number, now: number, ended: boolean): Clock {
  const ms = remaining(clock, ply, now);
  if (clock.mode === "3+2" && ms[ply % 2] > 0) ms[ply % 2] += 2000;
  return { mode: clock.mode, ms, start: ended ? undefined : now };
}

export function clockText(ms: number) {
  if (ms < 10000) return (Math.ceil(ms / 100) / 10).toFixed(1);
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
