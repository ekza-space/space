export const cycleMinutes = 10;
export const modes = ["auto", "day", "night"] as const;
export type LightMode = (typeof modes)[number];

const preference = "ekza.hall.lighting";
export function readLightMode(): LightMode {
  try {
    const saved = localStorage.getItem(preference);
    return modes.find(mode => mode === saved) ?? "auto";
  } catch {
    return "auto";
  }
}

export function saveLightMode(mode: LightMode) {
  try { localStorage.setItem(preference, mode); } catch { /* Session-only when storage is disabled. */ }
}

function smoothstep(low: number, high: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// Shared shader uniforms. Sample wall time so that joining late or resuming
// a suspended tab doesn't restart the cycle. Blend between samples to soften manual changes.
export class LightCycle {
  daylight = { value: 0 };
  twilight = { value: 0 };
  elevation = { value: 0 };
  drift = { value: 0 };

  update(mode: LightMode, now: number, blend = 1) {
    const period = cycleMinutes * 60_000;
    const phase = mode === "auto" ? (now % period) / period : mode === "day" ? 0 : .5;
    const angle = phase * Math.PI * 2;
    const altitude = Math.cos(angle);
    const day = smoothstep(-.32, .42, altitude);
    const warm = 1 - smoothstep(0, .56, Math.abs(altitude));
    this.daylight.value = this.daylight.value * (1 - blend) + day * blend;
    this.twilight.value = this.twilight.value * (1 - blend) + warm * blend;
    this.elevation.value = this.elevation.value * (1 - blend) + altitude * blend;
    this.drift.value = this.drift.value * (1 - blend) + Math.sin(angle) * blend;
  }
}
