import { normalizeAngle, SPRINT_MULTIPLIER } from "../../engine/player/movement";

// Keep the eye inside the 2.25 m landing pads and the 1.64 m main bridge.
// The narrower side of each landing leaves space for Orbit Kitten.
const pad = 2.02;
const bridge = 0.58;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export type WalkPose = { x: number; z: number; yaw: number; pitch: number; glance?: number };

// Visitors initially glance at the exhibit while walking straight down the
// bridge. Once they turn, movement follows their chosen view direction.
export function spawnWalk(stop: number, span: number, portrait: boolean): WalkPose {
  return { x: stop * span - 1.84, z: 0.31, yaw: 0, glance: portrait ? -0.41 : -0.29, pitch: -0.12 };
}

export function turnWalk(pose: WalkPose, horizontal: number, vertical: number) {
  if (horizontal) {
    pose.yaw = normalizeAngle(pose.yaw + (pose.glance ?? 0) + horizontal);
    pose.glance = 0;
  }
  pose.pitch = clamp(pose.pitch + vertical, -1.13, 1.08);
}

// Yaw zero looks along +X. Keep diagonal speed constant and preserve partial
// stick input. Project the position onto the deck so walking at an angle
// slides along a rail instead of catching on the edge of each platform.
export function stepWalk(
  pose: WalkPose,
  forward: number,
  right: number,
  sprint: boolean,
  dt: number,
  span: number,
  stops: number
) {
  const d =
    (4.1 * (sprint ? SPRINT_MULTIPLIER : 1) * clamp(dt, 0, 0.07)) / Math.max(1, Math.hypot(forward, right));
  const sin = Math.sin(pose.yaw),
    cos = Math.cos(pose.yaw);
  const x = pose.x + (forward * cos - right * sin) * d;
  const z = pose.z + (right * cos + forward * sin) * d;
  const end = (stops - 1) * span;
  // Respect the curved ends even when walking backwards off the first pad.
  const extent = Math.sqrt(Math.max(0, pad * pad - pose.z * pose.z));
  pose.x = clamp(x, -extent, end + extent);
  const stop = clamp(Math.round(pose.x / span), 0, stops - 1);
  const offset = pose.x - stop * span;
  const width = Math.max(0, pad * pad - offset * offset);
  const limit = Math.max(pose.x >= 0 && pose.x <= end ? bridge : 0, Math.sqrt(width));
  const clearance = Math.min(1.48, 0.36 + Math.abs(offset - 0.9) * 0.78);
  pose.z = clamp(z, -Math.min(clearance, limit), limit);
  return stop;
}
