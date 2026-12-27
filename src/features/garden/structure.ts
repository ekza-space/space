import { topology } from "./kepos/topology";
import type { TreeDocument } from "./kepos/document.mjs";
export const treeHeight = (count: number) => 2.28 + 3.46 * (1 - Math.exp(-count * 0.215));

// Only aggregate counts are available until a visitor opens a publication.
export function structure(doc: TreeDocument | undefined, count: number) {
  return topology(
    doc ?? {
      turns: Array.from({ length: Math.max(1, Math.min(10, count)) }, (_, i) => ({
        id: String(i),
        branch: "root",
      })),
      branches: [],
    },
  ).nodes;
}
