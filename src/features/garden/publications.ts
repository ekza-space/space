import type { Education } from "../teachers/education";
import { stringifyTree, parseTree, maxBytes, type TreeDocument } from "./kepos/document.mjs";

export type Entry = {
  id: string;
  title: string;
  author: string;
  mine: boolean;
  questions: number;
  branches: number;
};
export const listing = (pool: Education, mine: boolean, page: number) =>
  pool.grove<{ list: Entry[]; more: boolean }>({ op: "list", mine, page });
export const removePublication = (pool: Education, id: string) => pool.grove({ op: "remove", id });
export const address = (id: string) => location.origin + "/space/1#garden=" + id;

// A 128 KiB binary block stays below the relay's 256 KiB frame limit after base64 and JSON.
const chunk = 128 * 1024;
export async function publish(pool: Education, doc: TreeDocument) {
  const bytes = new TextEncoder().encode(stringifyTree(doc));
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    const block = bytes.subarray(offset, offset + chunk);
    let binary = "";
    for (let i = 0; i < block.length; i += 8192)
      binary += String.fromCharCode(...block.subarray(i, i + 8192));
    const last = offset + chunk >= bytes.length;
    const result = await pool.grove<{ id?: string }>({
      op: "put",
      part: offset / chunk,
      data: btoa(binary),
      last,
    });
    if (last && result.id) return result.id;
  }
  throw Error("invalid");
}
export async function readPublication(pool: Education, id: string) {
  const bytes: BlobPart[] = [];
  for (let part = 0; part < maxBytes / chunk; part++) {
    const row = await pool.grove<{ author: string; data: string; last: boolean }>({ op: "read", id, part });
    const block = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
    if (block.length > chunk) throw Error("invalid");
    bytes.push(block);
    if (row.last) {
      const text = await new Blob(bytes).text();
      return { doc: parseTree(text), author: row.author };
    }
  }
  throw Error("invalid");
}
