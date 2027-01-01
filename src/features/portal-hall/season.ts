export const styles = ["auto", "meadow", "new-year", "christmas"] as const;
export type HallStyle = typeof styles[number];
export type Season = Exclude<HallStyle, "auto">;

// Use one calendar for visitors in different time zones. Both Christmas
// windows include the eve and the following day.
export function seasonFor(style: HallStyle, date = new Date()): Season {
  if (style !== "auto") return style;
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  if ((month === 12 && day >= 24 && day <= 26) || (month === 1 && day >= 6 && day <= 8)) return "christmas";
  return (month === 12 && day >= 15) || (month === 1 && day <= 14) ? "new-year" : "meadow";
}

const key = "ekza.hall.season.v1";
export function readStyle() {
  let style: HallStyle = "auto", snow = true;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    style = styles.find(s => s === saved?.style) ?? style;
    snow = saved?.snow !== false;
  } catch { /* Continue without persistent preferences. */ }
  return { style, snow, season: seasonFor(style) };
}

export function saveStyle(style: HallStyle, snow: boolean) {
  try {
    localStorage.setItem(key, JSON.stringify({style, snow}));
  } catch { /* Session-only when storage is disabled. */ }
}


export function firZ(season: Season) {
  return season === "christmas" ? -2.45 : 0;
}
export const stableZ = 2.65;

// Never add solid scenery around a visitor already on the dais.
export function clearOfDisplay(season: Season, x: number, z: number) {
  return Math.hypot(x, z - firZ(season)) > 3.15 &&
    (season !== "christmas" || Math.abs(x) > 3.18 || Math.abs(z - stableZ) > 2.05);
}
