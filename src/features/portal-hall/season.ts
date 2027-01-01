import { celebration } from "../nativity/model";

export const styles = ["auto", "meadow", "new-year", "christmas"] as const;
export type HallStyle = typeof styles[number];
export type Season = Exclude<HallStyle, "auto">;

// Use one calendar for visitors in different time zones. Both Christmas
// windows include the eve and the following day.
export function seasonFor(style: HallStyle, date = new Date()): Season {
  if (style !== "auto") return style;
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  if (celebration(date)) return "christmas";
  return (month === 12 && day >= 15) || (month === 1 && day <= 14) ? "new-year" : "meadow";
}

const key = "ekza.hall.season.v1";
export function themeAt(style: HallStyle, date: Date) {
  return { season: seasonFor(style, date), born: celebration(date) !== "eve" };
}

export function readStyle() {
  let style: HallStyle = "auto", snow = true;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    style = styles.find(s => s === saved?.style) ?? style;
    snow = saved?.snow !== false;
  } catch { /* Continue without persistent preferences. */ }
  return { style, snow, ...themeAt(style, new Date()) };
}

export function saveStyle(style: HallStyle, snow: boolean) {
  try {
    localStorage.setItem(key, JSON.stringify({style, snow}));
  } catch { /* Session-only when storage is disabled. */ }
}


export const stableZ = 0;
// Half-extents of the platform shared by the visitors and the stable.
export const stageX = 4.75, stageDepth = 2.24, stageCenter = stableZ + .84;

// Never add solid scenery around a visitor already on the dais.
export function clearOfDisplay(season: Season, x: number, z: number) {
  if (season === "christmas")
    return Math.abs(x) > stageX + .68 || Math.abs(z - stageCenter) > stageDepth + .68;
  return season === "meadow" || Math.hypot(x, z) > 3.15;
}
