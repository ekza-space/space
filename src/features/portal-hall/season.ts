import { celebration } from "../nativity/model";

export const styles = ["auto", "meadow", "festive-meadow", "new-year", "christmas"] as const;
export type HallStyle = typeof styles[number];
export type Season = Exclude<HallStyle, "auto">;

// Ground cover, centrepiece and tour lighting are independent. In the shared
// hall the visitor's light mode and snowfall switch still take precedence.
export const scenery = {
  meadow: { ground: "grass", display: "none", tourLight: "day" },
  "festive-meadow": { ground: "drifts", display: "fir", tourLight: "day" },
  "new-year": { ground: "snow", display: "fir", tourLight: "night" },
  christmas: { ground: "snow", display: "stable", tourLight: "night" },
} as const satisfies Record<Season, {
  ground: "grass" | "drifts" | "snow";
  display: "none" | "fir" | "stable";
  tourLight: "day" | "night";
}>;
export type Ground = (typeof scenery)[Season]["ground"];

// Use one calendar for visitors in different time zones. Both Christmas
// windows include the eve and the following day.
export function seasonFor(style: HallStyle, date = new Date()): Season {
  if (style !== "auto") return style;
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  if (celebration(date)) return "christmas";
  return (month === 12 && day >= 15) || (month === 1 && day <= 14) ? "festive-meadow" : "meadow";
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
  if (scenery[season].display === "stable")
    return Math.abs(x) > stageX + .68 || Math.abs(z - stageCenter) > stageDepth + .68;
  return scenery[season].display === "none" || Math.hypot(x, z) > 3.15;
}
