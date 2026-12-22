import type { Vector3Tuple } from "../../engine/types";

export const edge = 72;
export const riverZ = 12;
export const summit = { x: 0, z: 59 };
export const meadow = { x: 0, z: 32 };
export type Place = { x: number; z: number };

export function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The western stream meanders into a broad lake on the east. Signed
// distance lets sand, water, reeds and the walkable bed share a shoreline.
export function shore(x: number, z: number) {
  const river = riverZ + 5.3 * Math.sin(x * .17) * smooth(3, 18, Math.abs(x)) - .21 * Math.min(0,x);
  const lake = Math.hypot((x - 24) * .79, (z - 2) * .92) - 15.5
    + .83 * Math.sin(z * .39) + .7 * Math.sin(x * .47 + z * .2);
  return Math.min(lake, Math.abs(z - river) - 3.9 - .5 * Math.sin(x * .39) + Math.max(0,x-19));
}

export function ground(x: number, z: number) {
  const d = shore(x, z);
  const detail = .26 * Math.cos(x * .51 + z * .28) + .14 * Math.sin(z * .61 - x * .43);
  const waves = 1.8 + Math.sin(.16*x + .097*z) + .8 * Math.cos(z * .21) + detail;
  const hill = 19 * (1 - smooth(3, 42, Math.hypot(x * .83, z - 62)));
  const ridge = smooth(43, 80, Math.hypot(x, z * (z < 0 ? 1 : .35)));
  return -.68 + 1.36 * smooth(-2.8, 2.8, d) +
    smooth(1, 14, d) * (waves * (1 - .45 * smooth(20, 35, z)) + hill + ridge * (10 + 6 * Math.sin(x*.13 - z*.09)));
}

export function trail(x: number, z: number) {
  const bend = smooth(6, 26, Math.abs(z - 12));
  const path = Math.sin(.19 * z) * bend * (z > 32 ? 4 : 1.9);
  const lakeLoop = Math.abs(Math.hypot((x - 24) * .79, (z - 2) * .92) - 21);
  return Math.min(Math.abs(x - path) + Math.max(0,-z-48,z-60), lakeLoop);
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
  return [x, ground(x,z) + 1.36, z];
}

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
