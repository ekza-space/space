import pack from "./catalog.json";

// This snapshot and the server's allow-list are pinned together by sync-space-props.
export const props = pack.items;
export type Prop = (typeof props)[number];
export const propReference = (id: string) => "ekza:prop:" + id;
export const lookupProp = (id: string) => props.find((p) => p.id === id);
export const referencedProp = (ref: string) => props.find((p) => propReference(p.id) === ref);
export function canPlace(item: Prop, owned: readonly string[]) {
  return (
    item.priceMinor === 0 ||
    (Number.isSafeInteger(item.priceMinor) && item.priceMinor > 0 && owned.includes(item.id))
  );
}
export type Placement = { prop: string; x: number; z: number; turn: number };
export const LIMIT = 18;
export function slot(x: number, z: number) {
  return {
    x: Math.max(-32, Math.min(32, Math.round(x * 4))),
    z: Math.max(-14, Math.min(7, Math.round(z * 4))),
  };
}
// Start a usable lounge when adding in any order. A duplicate gets a vacant spot.
const preferred: Record<string, [number, number, number]> = {
  "cloud-sofa": [-2.5, -2, 0],
  "tidal-piano": [4.5, -2.5, 7],
  "banana-palm": [-5.25, -2.25, 1],
  "sunday-table": [-2.25, 0.5, 0],
  "sunset-lamp": [0.25, -3, 0],
  "orbit-shelf": [-7.25, -3, 1],
  "solstice-rug": [-2.25, 0.25, 0],
  "apricot-chair": [0.5, 0.5, 7],
};
export function newPlacement(id: string, layout: Placement[]): Placement | undefined {
  if (layout.length >= LIMIT || !lookupProp(id)) return;
  const [x, z, turn] = preferred[id] ?? [0, 0, 0];
  const free = (x: number, z: number) =>
    layout.every((v) => v.prop === "solstice-rug" || Math.hypot(v.x - 4 * x, v.z - 4 * z) >= 7);
  if (!layout.some((p) => p.prop === id) && (id === "solstice-rug" || free(x, z)))
    return { prop: id, ...slot(x, z), turn };
  for (const row of [0, -3, 1.75])
    for (const col of [0, -3, 3, -6, 6, -8, 8]) {
      if (free(col, row)) return { prop: id, ...slot(col, row), turn };
    }
  return { prop: id, ...slot(x, z), turn };
}
