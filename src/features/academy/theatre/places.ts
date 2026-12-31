import type { XYZ } from "../kit";

// Places and seat meshes use the same local coordinates. The centre aisle
// stays clear for the camera, including in immersive mode.
export const tiers = [0, 0.19, 0.38];
export function bank(row: number, side: number) {
  const yaw = side * 0.11;
  const at = (x: number, y: number, z: number): XYZ => [
    side * 2.7 + x * Math.cos(yaw) + z * Math.sin(yaw),
    tiers[row] + y,
    2.03 + row * 1.56 + z * Math.cos(yaw) - x * Math.sin(yaw),
  ];
  return { at, yaw };
}

export function studentPlace(index: number) {
  const side = index % 2 === 0 ? -1 : 1;
  const { at, yaw } = bank(Math.floor(index / 4), side);
  return { at: at(side * (-1.44 + Math.floor((index % 4) / 2) * 0.96), 0.46, 0.01), yaw };
}
