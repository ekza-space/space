import type { Vector3Tuple } from "../../engine/types";

export const edge = 72;
export const riverZ = 12;
export const summit = { x: 2.85, z: 53.35 };
export const lookout = { x: 0, z: 55 };
export const meadow = { x: 0, z: 32 };
export type Place = { x: number; z: number };

// Stand beside the path, facing arrivals. Render and walk tests share the
// same local plane. The trail down to the first Rosecap stays clear.
export const gate = {
  x: meadow.x - 2.85,
  z: meadow.z - 1.9,
  yaw: Math.atan2(0.8, 0.6),
  width: 1.38,
  height: 2.1,
};
export const gateY = ground(gate.x, gate.z) + 1.65;
const sin = Math.sin(gate.yaw),
  cos = Math.cos(gate.yaw);
export function insideGate([x, y, z]: Vector3Tuple) {
  const dx = x - gate.x,
    dz = z - gate.z;
  const depth = dx * sin + dz * cos;
  const side = dx * cos - dz * sin;
  return Math.abs(depth) < 0.52 && (side / gate.width) ** 2 + ((y - gateY) / gate.height) ** 2 < 0.78;
}

export function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The western stream meanders into a broad lake on the east. Signed
// distance lets sand, water, reeds and the walkable bed share a shoreline.
export function shore(x: number, z: number) {
  const river = riverZ + 5.3 * Math.sin(x * 0.17) * smooth(3, 18, Math.abs(x)) - 0.21 * Math.min(0, x);
  const lake =
    Math.hypot((x - 24) * 0.79, (z - 2) * 0.92) -
    15.5 +
    0.83 * Math.sin(z * 0.39) +
    0.7 * Math.sin(x * 0.47 + z * 0.2);
  return Math.min(lake, Math.abs(z - river) - 3.9 - 0.5 * Math.sin(x * 0.39) + Math.max(0, x - 19));
}

export function ground(x: number, z: number) {
  const d = shore(x, z);
  const detail = 0.26 * Math.cos(x * 0.51 + z * 0.28) + 0.14 * Math.sin(z * 0.61 - x * 0.43);
  const waves = 1.8 + Math.sin(0.16 * x + 0.097 * z) + 0.8 * Math.cos(z * 0.21) + detail;
  const outlook = 8 * smooth(37, 56, z) * (1 - smooth(5, 30, Math.abs(x)));
  const hill = outlook + 19 * (1 - smooth(3, 42, Math.hypot(x * 0.83, z - 62)));
  const ridge = smooth(43, 80, Math.hypot(x, z * (z < 0 ? 1 : 0.35)));
  const level =
    -0.68 +
    1.36 * smooth(-2.8, 2.8, d) +
    smooth(1, 14, d) *
      (waves * (1 - 0.45 * smooth(20, 35, z)) + hill + ridge * (10 + 6 * Math.sin(x * 0.13 - z * 0.09)));
  const pad = Math.hypot(x, z - meadow.z);
  return 6.32 + (level - 6.32) * smooth(1.1, 4.7, pad);
}

export function trail(x: number, z: number) {
  const bend = smooth(6, 26, Math.abs(z - 12));
  const path = Math.sin(0.19 * z) * bend * (z > 32 ? 4 : 1.9);
  const lakeLoop = Math.abs(Math.hypot((x - 24) * 0.79, (z - 2) * 0.92) - 21);
  return Math.min(Math.abs(x - path) + Math.max(0, -z - 48, z - 60), lakeLoop);
}

export const bridgeHalf = 7;
export const bridgeWidth = 2.45;
export function deck(z: number) {
  return 2.13 - 1.32 * ((z - riverZ) / bridgeHalf) ** 2;
}
export function onBridge(x: number, z: number) {
  return Math.abs(x) < bridgeWidth && Math.abs(z - riverZ) <= bridgeHalf;
}
export function spawnAt({ x, z }: Place): Vector3Tuple {
  return [x, ground(x, z) + 1.36, z];
}

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
