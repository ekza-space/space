/**
 * Core world-space height for an ordinary player avatar. This matches the
 * existing Rapier capsule's full 2 × (halfHeight + radius) height.
 */
export const DEFAULT_WORLD_AVATAR_HEIGHT = 2.5;

export const MIN_AVATAR_HEIGHT_SCALE = 0.5;
export const MAX_AVATAR_HEIGHT_SCALE = 2;
export const MIN_AVATAR_INSTANCE_SCALE = 0.1;
export const MAX_AVATAR_INSTANCE_SCALE = 4;

export type AvatarHeightTrait = {
  traitType: string;
  value: string | number;
};

const finiteNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Stable, model-owned height multiplier (metadata/manifest; 1 = standard). */
export function normalizeAvatarHeightScale(value: unknown): number {
  return clamp(
    finiteNumber(value) ?? 1,
    MIN_AVATAR_HEIGHT_SCALE,
    MAX_AVATAR_HEIGHT_SCALE
  );
}

/** Temporary per-instance multiplier used by effects and development tools. */
export function normalizeAvatarInstanceScale(value: unknown): number {
  return clamp(
    finiteNumber(value) ?? 1,
    MIN_AVATAR_INSTANCE_SCALE,
    MAX_AVATAR_INSTANCE_SCALE
  );
}

/**
 * Effective visual height. Geometry normalization itself lives in
 * `@ekza/avatar-renderer`; this is the host world's sizing policy.
 */
export function resolveAvatarWorldHeight(args: {
  worldHeight?: number;
  avatarHeightScale?: unknown;
  instanceScale?: unknown;
} = {}): number {
  const requestedWorldHeight = finiteNumber(args.worldHeight);
  const worldHeight = Math.max(
    0,
    requestedWorldHeight ?? DEFAULT_WORLD_AVATAR_HEIGHT
  );
  return (
    worldHeight *
    normalizeAvatarHeightScale(args.avatarHeightScale) *
    normalizeAvatarInstanceScale(args.instanceScale)
  );
}

const HEIGHT_SCALE_TRAITS = new Set([
  "avatarheightscale",
  "avatarscale",
  "heightmultiplier",
  "heightscale",
]);

/** Read an explicit dimensionless height multiplier from NFT traits. */
export function avatarHeightScaleFromTraits(
  traits: readonly AvatarHeightTrait[] | null | undefined
): number | undefined {
  if (!traits) return undefined;
  for (const trait of traits) {
    const key = trait.traitType.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!HEIGHT_SCALE_TRAITS.has(key)) continue;
    return normalizeAvatarHeightScale(trait.value);
  }
  return undefined;
}
